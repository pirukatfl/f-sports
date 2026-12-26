// Leituras e escritas das regras da pelada, iguais para o dono e o admin (fase 16). Banco sem a migration 20270117:
// as leituras devolvem "sem regras" e a tela segue como antes.
import type { GameSummary, Presence } from './game';
import { RULES, checkRules, markHeld, rulesError, toRules, type Rules, type RulesResult } from './rules';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Regras do time; null = o banco ainda não as tem. */
export async function readTeamRules(db: Db, teamId: string): Promise<Rules | null> {
  const { data, error } = await db
    .from('team_rules')
    .select('priority, priority_hours, keeper_free, late_hours, reminders')
    .eq('team_id', teamId)
    .maybeSingle();
  return error ? null : toRules(data);
}

export async function writeTeamRules(db: Db, teamId: string, form: unknown): Promise<RulesResult> {
  const r = checkRules(form);
  if (!r) return { ok: false, msg: rulesError(undefined) };
  const { error } = await db.rpc('set_team_rules', {
    p_team: teamId,
    p_priority: r.priority,
    p_priority_hours: r.priorityHours,
    p_keeper_free: r.keeperFree,
    p_late_hours: r.lateHours,
    p_reminders: r.reminders,
  });
  return error ? { ok: false, msg: rulesError(error.code) } : { ok: true, msg: RULES.saved };
}

/** Põe no jogo aberto o que as regras mudam na tela: até quando vale a prioridade, quem espera por ela e o atraso. */
export async function applyRules(db: Db, game: GameSummary, list: Presence[]): Promise<Presence[]> {
  if (game.phase !== 'open') return list;
  const [row, rules] = await Promise.all([
    db.from('team_games').select('priority_until').eq('id', game.game_id).maybeSingle(),
    readTeamRules(db, game.team_id),
  ]);
  if (row.error || !rules) return list;
  const now = Date.now();
  if (rules.lateHours > 0) {
    game.late_from = new Date(Date.parse(game.starts_at) - rules.lateHours * 3_600_000).toISOString();
    game.late = now > Date.parse(game.late_from);
  }
  const until = (row.data?.priority_until as string | null | undefined) ?? null;
  if (!until || Date.parse(until) <= now) return list;
  game.held_until = until;
  const answers = await db.from('team_game_players').select('user_id, regular, answered_at').eq('game_id', game.game_id);
  if (answers.error) return list;
  return markHeld(list, answers.data as { user_id: string; regular: boolean; answered_at: string }[], until, now);
}
