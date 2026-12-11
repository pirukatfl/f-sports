'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isUuid, lineupError, numberTaken, parseNumber, parsePosition, parseSlot, type LineupResult } from '@/lib/lineup';

/**
 * Manda o jogador para um slot (1..titulares do esporte do time) ou para o banco (null). Troca com o ocupante numa única
 * chamada ao banco. O formato é checado aqui; a vaga real é do banco (set_lineup_slot responde 22023 se ela não existe).
 */
export async function moveToSlot(teamId: string, userId: string, slot: number | null): Promise<LineupResult> {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui, sem confiar no isOwner da página.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: lineupError('42501') };

  const s = parseSlot(slot);
  if (!isUuid(teamId) || !isUuid(userId) || s === undefined) return { ok: false, error: lineupError(undefined) };

  // Argumentos nomeados iguais aos parâmetros do SQL. O dono é checado dentro da função (RLS/42501).
  const { error } = await supabase.rpc('set_lineup_slot', { p_team: teamId, p_user: userId, p_slot: s });
  if (error) {
    if (error.code === 'P0002') {
      revalidatePath(`/times/${teamId}`);
      return { ok: false, error: lineupError(error.code), gone: true };
    }
    if (error.code === '22023') {
      // A vaga sumiu (o admin diminuiu os titulares): atualiza a página para o painel mostrar as vagas de agora.
      revalidatePath(`/times/${teamId}`);
      return { ok: false, error: lineupError('22023') };
    }
    return { ok: false, error: lineupError(error.code) };
  }

  revalidatePath(`/times/${teamId}`);
  return { ok: true };
}

/** Define a posição do jogador. A RLS filtra quem não é dono para 0 linhas, então "sem erro" não é sucesso: confere com .select(). */
export async function setPosition(teamId: string, userId: string, position: string): Promise<LineupResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: lineupError('42501') };

  const pos = parsePosition(position);
  if (!isUuid(teamId) || !isUuid(userId) || pos === null) return { ok: false, error: lineupError(undefined) };

  const { data, error } = await supabase
    .from('team_members')
    .update({ position: pos })
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .select('user_id');
  if (error) {
    if (error.code === '23503') {
      // Sigla fora do esporte do time (team_members_position_fkey): atualiza a página com as posições de agora.
      revalidatePath(`/times/${teamId}`);
      return { ok: false, error: lineupError('23503') };
    }
    return { ok: false, error: lineupError(error.code) };
  }
  if (!data || data.length === 0) return { ok: false, error: lineupError('42501') };

  revalidatePath(`/times/${teamId}`);
  return { ok: true };
}

/**
 * O dono remove um jogador do time. O dono nunca remove a si mesmo; a policy "dono remove ou jogador sai" e o filtro de role
 * só deixam apagar linha de não-dono. As notas do jogador neste time saem junto (cascade). "Sem erro" com 0 linhas não é sucesso.
 */
export async function removeMember(teamId: string, userId: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  if (!isUuid(teamId) || !isUuid(userId) || userId === user.id) return { ok: false };

  const { data, error } = await supabase
    .from('team_members')
    .delete()
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .neq('role', 'owner')
    .select('user_id');

  // Revalida em qualquer desfecho: se o jogador já tinha saído, a lista precisa atualizar.
  revalidatePath(`/times/${teamId}`);
  return { ok: !error && Boolean(data?.length) };
}

/** Define (1..99) ou tira (vazio) o número. Sem checagem prévia: só a unique (team_id, number) é livre de corrida. */
export async function setNumber(teamId: string, userId: string, raw: string): Promise<LineupResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: lineupError('42501') };

  if (!isUuid(teamId) || !isUuid(userId)) return { ok: false, error: lineupError(undefined) };
  const n = parseNumber(raw);
  if (n === undefined) return { ok: false, error: lineupError('23514') };

  const { data, error } = await supabase
    .from('team_members')
    .update({ number: n })
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .select('user_id');
  if (error) {
    if (error.code === '23505' && n !== null) {
      // Número repetido (team_members_team_number_key): só agora consulta quem o tem, para dizer o nome.
      const { data: other } = await supabase
        .from('team_members')
        .select('profiles!team_members_user_id_fkey(name)')
        .eq('team_id', teamId)
        .eq('number', n)
        .neq('user_id', userId)
        .maybeSingle();
      const prof = (Array.isArray(other?.profiles) ? other.profiles[0] : other?.profiles) as { name: string } | null | undefined;
      return { ok: false, error: numberTaken(prof?.name ?? 'outro jogador') };
    }
    return { ok: false, error: lineupError(error.code) };
  }
  if (!data || data.length === 0) return { ok: false, error: lineupError('42501') };

  revalidatePath(`/times/${teamId}`);
  return { ok: true };
}
