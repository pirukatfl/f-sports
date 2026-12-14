'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { DRAW_CLEARED, type DrawSaveResult } from '@/lib/draw';
import { gameError, type GameResult, type PresenceResult } from '@/lib/game';
import { endGame as writeEnd, writeGame, writePresence } from '@/lib/game-write';
import { isUuid } from '@/lib/lineup';
import { teamError, type TeamResult } from '@/lib/team';
import { writeDraw, writeFormation, type TeamRow } from '@/lib/team-write';

// Toda action exportada começa com requireAdmin(): Server Actions são endpoints POST públicos.
// A barreira real está nas funções do banco, que conferem is_admin() de novo.

type Db = Awaited<ReturnType<typeof requireAdmin>>;

/** Qualquer time, por admin_team(): a RLS de `teams` só mostra os times de quem está logado. */
async function anyTeam(supabase: Db, teamId: string): Promise<TeamRow | null> {
  if (!isUuid(teamId)) return null;
  const { data } = await supabase.rpc('admin_team', { p_team: teamId }).maybeSingle();
  return data as TeamRow | null;
}

/** Depois de cada escrita, com ou sem sucesso: o painel, a página do admin, a do time e "Seus times" leem os dados de agora. */
function refresh(teamId: string) {
  if (!isUuid(teamId)) return;
  revalidatePath('/admin');
  revalidatePath(`/admin/times/${teamId}`);
  revalidatePath(`/times/${teamId}`);
  revalidatePath('/times');
}

/** Formação de qualquer time (D-07), com as mesmas regras e textos do dono. */
export async function saveTeamFormation(teamId: string, form: FormData): Promise<TeamResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result = team
    ? await writeFormation(supabase, team, form, 'admin')
    : { ok: false, msg: teamError('P0002', 'admin', 'time') };
  refresh(teamId);
  return result;
}

/** Salva o sorteio de qualquer time (D-07). Não muda a escalação. */
export async function saveDraw(teamId: string, mode: unknown, picks: unknown, drawn: unknown): Promise<DrawSaveResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result = team
    ? await writeDraw(supabase, team, mode, picks, drawn, 'admin')
    : { ok: false, msg: teamError('P0002', 'admin', 'sorteio') };
  refresh(teamId);
  return result;
}

/** Apaga o último sorteio: o time perde a aba "Último sorteio". Só o painel tem este botão. */
export async function clearDraw(teamId: string): Promise<TeamResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  // clear_team_draw não reclama de time que não existe: quem confere é a leitura acima.
  const { error } = team ? await supabase.rpc('clear_team_draw', { p_team: team.id }) : { error: { code: 'P0002' } };
  refresh(teamId);
  return error ? { ok: false, msg: teamError(error.code, 'admin', 'sorteio') } : { ok: true, msg: DRAW_CLEARED };
}

/** Abre o próximo jogo de qualquer time (`gameId` null) ou edita o atual (D-08), com as mesmas regras e textos do dono. */
export async function saveGame(teamId: string, gameId: string | null, form: unknown): Promise<GameResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result: GameResult =
    team && (gameId === null || isUuid(gameId))
      ? await writeGame(supabase, team.id, gameId, form, 'admin')
      : { ok: false, msg: gameError(undefined, 'admin', 'jogo') };
  refresh(teamId);
  return result;
}

/** Cancela ou encerra o jogo atual de qualquer time (D-08). */
export async function endGame(teamId: string, gameId: string, how: unknown): Promise<GameResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result: GameResult =
    team && isUuid(gameId)
      ? await writeEnd(supabase, gameId, how, 'admin')
      : { ok: false, msg: gameError(undefined, 'admin', 'jogo') };
  refresh(teamId);
  return result;
}

/** Marca a presença de qualquer jogador (D-03, D-08), também depois do começo; `answer` null tira a resposta. */
export async function markPresence(teamId: string, gameId: string, userId: string, answer: unknown): Promise<PresenceResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result: PresenceResult =
    team && isUuid(gameId) && isUuid(userId)
      ? await writePresence(supabase, gameId, userId, answer, 'admin')
      : { ok: false, msg: gameError(undefined, 'admin', 'presenca') };
  refresh(teamId);
  return result;
}
