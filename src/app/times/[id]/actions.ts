'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isUuid, lineupError, parsePosition, parseSlot, type LineupResult } from '@/lib/lineup';

/** Manda o jogador para um slot (1..5) ou para o banco (null). Troca com o ocupante numa única chamada ao banco. */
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
  if (error) return { ok: false, error: lineupError(error.code) };
  if (!data || data.length === 0) return { ok: false, error: lineupError('42501') };

  revalidatePath(`/times/${teamId}`);
  return { ok: true };
}
