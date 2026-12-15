'use server';

import { revalidatePath } from 'next/cache';
import type { DrawSaveResult } from '@/lib/draw';
import { gameError, type GameResult, type PresenceResult } from '@/lib/game';
import { endGame as writeEnd, writeGame, writePresence } from '@/lib/game-write';
import { createClient } from '@/lib/supabase/server';
import { isUuid, lineupError, type LineupResult } from '@/lib/lineup';
import { writeLineupTwo, writeNumber, writePosition, writeRemoval, writeSlot } from '@/lib/lineup-write';
import { SESSION_EXPIRED } from '@/lib/ratings';
import { teamError, type TeamResult } from '@/lib/team';
import { writeDraw, writeFormation } from '@/lib/team-write';

/** Autentica antes de olhar qualquer argumento: o isOwner da página não vale (Server Actions são endpoints POST públicos) e o banco decide o resto. */
async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user && { supabase, userId: user.id };
}

/** Em qualquer desfecho da escrita: uma recusa quer dizer que a tela estava velha. Só atualiza caminho de time de verdade. */
function refreshTeam(teamId: string) {
  if (isUuid(teamId)) revalidatePath(`/times/${teamId}`);
}

/**
 * Manda o jogador para um slot (1..titulares do esporte do time) ou para o banco (null), no Time A ou no B. Troca com o
 * ocupante numa única chamada ao banco; o formato e a vaga são conferidos em writeSlot.
 */
export async function moveToSlot(teamId: string, userId: string, slot: number | null, side: 1 | 2 = 1): Promise<LineupResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, error: lineupError('42501') };
  const result = await writeSlot(auth.supabase, teamId, userId, slot, side, 'dono');
  refreshTeam(teamId);
  return result;
}

/** Define a posição do jogador (a RLS filtra quem não é dono para 0 linhas; writePosition confere). */
export async function setPosition(teamId: string, userId: string, position: string): Promise<LineupResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, error: lineupError('42501') };
  const result = await writePosition(auth.supabase, teamId, userId, position, 'dono');
  refreshTeam(teamId);
  return result;
}

/**
 * O dono remove um jogador do time. O dono nunca remove a si mesmo; a policy "dono remove ou jogador sai" e o filtro de role
 * só deixam apagar linha de não-dono. As notas do jogador neste time saem junto (cascade). "Sem erro" com 0 linhas não é sucesso.
 */
export async function removeMember(teamId: string, userId: string): Promise<{ ok: boolean }> {
  const auth = await signedIn();
  if (!auth || userId === auth.userId) return { ok: false };
  const result = await writeRemoval(auth.supabase, teamId, userId);
  // Em qualquer desfecho: se o jogador já tinha saído, a lista precisa atualizar.
  refreshTeam(teamId);
  return result;
}

/** Guarda no time o modo 1 time / 2 times do campinho (dono ou admin; o banco recusa voltar com gente no Time B). */
export async function setLineupTwo(teamId: string, two: boolean): Promise<LineupResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, error: lineupError('42501') };
  const result = await writeLineupTwo(auth.supabase, teamId, two, 'dono');
  refreshTeam(teamId);
  return result;
}

/** Define (1..99) ou tira (vazio) o número. Só a unique (team_id, number) é livre de corrida; writeNumber não consulta antes. */
export async function setNumber(teamId: string, userId: string, raw: string): Promise<LineupResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, error: lineupError('42501') };
  const result = await writeNumber(auth.supabase, teamId, userId, raw, 'dono');
  refreshTeam(teamId);
  return result;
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
