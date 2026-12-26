// Leituras e escritas da chegada e das faltas, iguais para o jogador, o dono e o admin (fase 16). Banco sem a
// migration 20270117: a leitura devolve null e a tela segue sem o bloco.
import { arrivalError, type ArrivalData, type ArrivalResult, type Mark } from './arrival';
import { readGuests } from './game-write';
import { guestKey, guestLabel } from './guests';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;
const HOUR = 3_600_000;

/**
 * O jogo em que dá para marcar chegada ou falta agora: o último não cancelado entre 48 h atrás e daqui a 1 h. Não é o
 * "jogo aberto": no semanal, o da semana seguinte já pode estar aberto enquanto ainda se marcam as faltas deste.
 */
export async function readArrival(db: Db, teamId: string, meId: string | null, canManage: boolean): Promise<ArrivalData | null> {
  const now = Date.now();
  const { data: game, error } = await db
    .from('team_games')
    .select('id, starts_at, status')
    .eq('team_id', teamId)
    .neq('status', 'cancelled')
    .gte('starts_at', new Date(now - 48 * HOUR).toISOString())
    .lte('starts_at', new Date(now + HOUR).toISOString())
    .order('starts_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !game) return null;
  const id = game.id as string;
  const [marks, list] = await Promise.all([db.rpc('game_marks_list', { p_game: id }), db.rpc('team_game_list', { p_game: id })]);
  if (marks.error || list.error || !Array.isArray(list.data)) return null;
  const guests = await readGuests(db, id);
  const confirmed = [
    ...(list.data as { user_id: string; answer: string; wait: number | null }[])
      .filter((p) => p.answer !== 'out' && p.wait === 0)
      .map((p) => ({ id: p.user_id })),
    ...guests.filter((g) => g.wait === 0).map((g) => ({ id: guestKey(g.guest_id), name: guestLabel(g.name) })),
  ];
  const start = Date.parse(game.starts_at as string);
  const selfOpen = game.status === 'open' && now <= start + 12 * HOUR && confirmed.some((c) => c.id === meId);
  if (!canManage && !selfOpen) return null;
  return { gameId: id, confirmed, marks: (marks.data ?? []) as Mark[], selfOpen, started: now >= start };
}

export async function writeArrival(db: Db, gameId: string, player: string | null, arrived: boolean): Promise<ArrivalResult> {
  const { error } = await db.rpc('set_arrival', { p_game: gameId, p_player: player, p_arrived: arrived });
  return error ? { ok: false, msg: arrivalError(error.code) } : { ok: true, msg: arrived ? 'Chegada marcada.' : 'Chegada desmarcada.' };
}

export async function writeNoShow(db: Db, gameId: string, player: string, noShow: boolean): Promise<ArrivalResult> {
  const { error } = await db.rpc('set_no_show', { p_game: gameId, p_player: player, p_no_show: noShow });
  return error ? { ok: false, msg: arrivalError(error.code) } : { ok: true, msg: noShow ? 'Falta registrada.' : 'Falta retirada.' };
}

export type AbsenceRow = { user_id: string; name: string; no_shows: number; late_outs: number };

/** Faltas do elenco nos últimos 10 jogos (só quem administra e o admin); banco sem a migration = nada. */
export async function readAbsences(db: Db, teamId: string): Promise<AbsenceRow[]> {
  const res = await db.rpc('team_absences', { p_team: teamId });
  return res.error ? [] : ((res.data ?? []) as AbsenceRow[]);
}
