'use server';

import { revalidatePath } from 'next/cache';
import type { DrawSaveResult } from '@/lib/draw';
import { gameError, type GameResult, type PresenceResult } from '@/lib/game';
import { endGame as writeEnd, writeGame, writePresence } from '@/lib/game-write';
import { createClient } from '@/lib/supabase/server';
import {
  isUuid,
  lineupError,
  numberTaken,
  parseNumber,
  parsePosition,
  parseSlot,
  positionAllowed,
  type LineupResult,
} from '@/lib/lineup';
import { SESSION_EXPIRED } from '@/lib/ratings';
import { teamError, type TeamResult } from '@/lib/team';
import { writeDraw, writeFormation } from '@/lib/team-write';

/**
 * Manda o jogador para um slot (1..titulares do esporte do time) ou para o banco (null). Troca com o ocupante numa única
 * chamada ao banco. O formato é checado aqui; a vaga real é do banco (set_lineup_slot responde 22023 se ela não existe).
 */
export async function moveToSlot(teamId: string, userId: string, slot: number | null, side: 1 | 2 = 1): Promise<LineupResult> {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui, sem confiar no isOwner da página.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: lineupError('42501') };

  const s = parseSlot(slot);
  if (!isUuid(teamId) || !isUuid(userId) || s === undefined) return { ok: false, error: lineupError(undefined) };

  // Argumentos nomeados iguais aos parâmetros do SQL. O dono é checado dentro da função (RLS/42501).
  const { error } = await supabase.rpc('set_lineup_slot', { p_team: teamId, p_user: userId, p_slot: s, p_side: side === 2 ? 2 : 1 });
  if (error) {
    if (error.code === 'P0002') {
      revalidatePath(`/times/${teamId}`);
      return { ok: false, error: lineupError(error.code), gone: true };
    }
    // 23503 aqui é a FK da vaga (team_members_team_slot_fkey): os titulares diminuíram entre a checagem e o
    // UPDATE (IN-02). As posições gravadas por set_lineup_slot vêm de sport_slots, que já tem FK para positions.
    if (error.code === '22023' || error.code === '23503') {
      // A vaga sumiu (a formação do time ou do esporte diminuiu): atualiza a página para o painel mostrar as vagas de agora.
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

  // Posição desativada não entra (WR-07): a FK só confere que a sigla existe no esporte, e uma aba aberta antes
  // de o admin desativar ainda mostra o botão. Quem já tem a posição continua com ela. Checagem do app; o banco
  // não exige `active` aqui (risco aceito, sem migration).
  const { data: member, error: memberError } = await supabase
    .from('team_members')
    .select('sport, position')
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .maybeSingle();
  if (memberError) return { ok: false, error: lineupError(memberError.code) };
  if (member && member.position !== pos) {
    const { data: active, error: activeError } = await supabase
      .from('positions')
      .select('key')
      .eq('sport', member.sport)
      .eq('key', pos)
      .eq('active', true)
      .maybeSingle();
    if (activeError) return { ok: false, error: lineupError(activeError.code) };
    if (!positionAllowed(pos, member.position, active !== null)) {
      // Mesma resposta da sigla fora do esporte: atualiza a página com as posições de agora.
      revalidatePath(`/times/${teamId}`);
      return { ok: false, error: lineupError('23503') };
    }
  }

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

/** Guarda no time o modo 1 time / 2 times do campinho (dono ou admin; o banco recusa voltar com gente no Time B). */
export async function setLineupTwo(teamId: string, two: boolean): Promise<LineupResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: lineupError('42501') };
  if (!isUuid(teamId)) return { ok: false, error: lineupError(undefined) };
  const { error } = await supabase.rpc('set_lineup_two', { p_team: teamId, p_two: two });
  if (error) {
    if (error.code === '23514') return { ok: false, error: 'Mande o Time B para o banco antes de voltar para 1 time.' };
    return { ok: false, error: lineupError(error.code) };
  }
  revalidatePath(`/times/${teamId}`);
  return { ok: true };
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

/** Autentica e lê o time do dono. Um teamId de outro time (ou de um time em que só é membro) não acha linha. */
async function ownTeam(teamId: string, what: 'time' | 'sorteio' = 'time') {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: SESSION_EXPIRED };
  if (!isUuid(teamId)) return { error: teamError(undefined, 'dono', what) };
  const { data: team, error } = await supabase
    .from('teams')
    .select('id, sport, formation')
    .eq('id', teamId)
    .eq('owner_id', user.id)
    .maybeSingle();
  if (!team) return { error: teamError(error ? undefined : '42501', 'dono', what) };
  return { supabase, team };
}

/** Formação do time (D-01). A permissão de verdade está em set_team_formation; o texto do erro nunca vem do banco. */
export async function saveTeamFormation(teamId: string, form: FormData): Promise<TeamResult> {
  const own = await ownTeam(teamId);
  if (own.error !== undefined) return { ok: false, msg: own.error };
  const result = await writeFormation(own.supabase, own.team, form, 'dono');
  // Em qualquer desfecho: se alguém entrou numa vaga que some, a lista de quem vai para o banco precisa atualizar.
  revalidatePath(`/times/${teamId}`);
  return result;
}

/** Salva o sorteio (D-05). Não muda a escalação. Quem pode salvar é decidido em save_team_draw. */
export async function saveDraw(teamId: string, mode: unknown, picks: unknown, drawn: unknown): Promise<DrawSaveResult> {
  const own = await ownTeam(teamId, 'sorteio');
  if (own.error !== undefined) return { ok: false, msg: own.error };
  const result = await writeDraw(own.supabase, own.team, mode, picks, drawn, 'dono');
  // Em qualquer desfecho: se alguém saiu ou a formação mudou, o próximo sorteio precisa dos dados de agora.
  revalidatePath(`/times/${teamId}`);
  return result;
}

/** Autentica antes de olhar qualquer argumento: as actions do jogo valem para qualquer membro, e o banco decide o resto. */
async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user && { supabase, userId: user.id };
}

/** Em qualquer desfecho: uma recusa quer dizer que a tela estava velha. */
function refreshGame(teamId: string) {
  revalidatePath(`/times/${teamId}`);
  revalidatePath('/times');
}

/** Abre o próximo jogo (`gameId` null) ou edita o atual (D-02, D-06). Só o dono passa, decidido no banco. */
export async function saveGame(teamId: string, gameId: string | null, form: unknown): Promise<GameResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || (gameId !== null && !isUuid(gameId))) return { ok: false, msg: gameError(undefined, 'dono', 'jogo') };
  const result = await writeGame(auth.supabase, teamId, gameId, form, 'dono');
  refreshGame(teamId);
  return result;
}

/** Cancela ou encerra o jogo atual (D-06). Só o dono passa, decidido no banco. */
export async function endGame(teamId: string, gameId: string, how: unknown): Promise<GameResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId)) return { ok: false, msg: gameError(undefined, 'dono', 'jogo') };
  const result = await writeEnd(auth.supabase, gameId, how, 'dono');
  refreshGame(teamId);
  return result;
}

/** Resposta de presença (D-03): a própria, até a hora do jogo, ou a de qualquer jogador, se for o dono. */
export async function markPresence(teamId: string, gameId: string, userId: string, answer: unknown): Promise<PresenceResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  const who = userId === auth.userId ? 'jogador' : 'dono';
  if (!isUuid(teamId) || !isUuid(gameId) || !isUuid(userId)) return { ok: false, msg: gameError(undefined, who, 'presenca') };
  const result = await writePresence(auth.supabase, gameId, userId, answer, who);
  refreshGame(teamId);
  return result;
}
