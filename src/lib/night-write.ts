// Leituras e escritas da noite de pelada (fase 14), iguais para o elenco e para o admin. Só actions e páginas que já
// autenticaram chamam. Quem pode o quê é do banco; o texto do erro dele nunca sai daqui.
import { nightError, type NightEvent, type NightRules, type NightState } from './night';
import type { Sent } from './night-queue';
import type { createClient } from './supabase/server';
import type { TeamResult } from './team';

type Db = Awaited<ReturnType<typeof createClient>>;

/** A noite do jogo, ou null (sem noite, ou banco sem a migration 20270115). Outra falha interrompe a página. */
export async function readNight(db: Db, gameId: string): Promise<NightState | null> {
  const { data, error } = await db.rpc('night_state', { p_game: gameId });
  if (error?.code === 'PGRST202') return null;
  if (error) throw new Error('noite: leitura falhou');
  return (data as NightState | null) ?? null;
}

/** As regras do time para a próxima noite; sem linha (ou sem a migration) = as padrão. */
export async function readRules(db: Db, teamId: string): Promise<NightRules | null> {
  const { data } = await db.from('team_night_rules').select('minutes, goals, tie, max_wins, scorers').eq('team_id', teamId).maybeSingle();
  return (data as NightRules | null) ?? null;
}

const done = (error: { code?: string } | null, msg: string): TeamResult =>
  error ? { ok: false, msg: nightError(error.code) } : { ok: true, msg };

export type NewSide = { name: string; color: string; players: { user_id?: string; guest_id?: string; keeper: boolean }[] };

export async function writeNight(db: Db, gameId: string, sides: NewSide[], presence: string) {
  const { error } = await db.rpc('start_night', { p_game: gameId, p_sides: sides, p_presence: presence });
  return done(error, 'Noite montada.');
}

export async function writeRules(db: Db, teamId: string, r: NightRules) {
  const { error } = await db.rpc('set_night_rules', {
    p_team: teamId, p_minutes: r.minutes, p_goals: r.goals, p_tie: r.tie, p_max_wins: r.max_wins, p_scorers: r.scorers,
  });
  return done(error, 'Regras salvas.');
}

export async function writeTake(db: Db, gameId: string) {
  const { error } = await db.rpc('take_board', { p_game: gameId });
  return done(error, 'O placar é seu.');
}

export async function writeEndNight(db: Db, gameId: string) {
  const { error } = await db.rpc('end_night', { p_game: gameId });
  return done(error, 'Noite encerrada.');
}

/** `final` = tentar de novo não adianta (sem permissão, prazo vencido, lote inválido). */
export async function writeEvents(db: Db, gameId: string, events: NightEvent[]): Promise<Sent> {
  const { data, error } = await db.rpc('night_apply', { p_game: gameId, p_events: events });
  if (error) return { ok: false, final: ['42501', 'PT410', '22023', 'P0002'].includes(error.code ?? '') };
  const res = data as { done: string[]; rejected: { id: string; why: string }[] };
  return { ok: true, done: res.done, rejected: res.rejected };
}
