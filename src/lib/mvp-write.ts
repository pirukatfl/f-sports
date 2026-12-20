// Leituras e voto do MVP da partida, iguais para o jogador, o dono e o admin (fase 7).
// Módulo comum de servidor, sem a diretiva de Server Actions: só páginas e actions que já autenticaram chamam estas
// funções. Janela, quem vota e quem vê o quê são do banco; o texto do erro dele nunca sai daqui.
import {
  mvpError,
  toAdminMvp,
  toMvpState,
  toPlayerMvps,
  type AdminMvp,
  type MvpResult,
  type MvpState,
  type PlayerMvps,
} from './mvp';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Partidas apuradas mostradas no histórico do time (sem paginação). */
const HISTORY = 20;
/** Jogos com votos mostrados ao admin. */
const ADMIN_GAMES = 10;

/**
 * Apura as votações que já fecharam: do time, ou de todos os times de quem chama. O resultado só existe depois desta
 * chamada (não há agendador). Uma falha (banco sem a migration 20261223, rede) não derruba a página: a próxima leitura
 * tenta de novo.
 */
export async function settleMvps(db: Db, teamId?: string): Promise<void> {
  await db.rpc('settle_team_mvps', teamId ? { p_team: teamId } : {});
}

/**
 * Votação do último jogo e, com `full`, o histórico e o MVP do mês. O MVP é um extra: uma leitura que falha devolve
 * null e a tela some com ele, em vez de derrubar a página do time.
 */
export async function readMvp(db: Db, teamId: string, full: boolean): Promise<MvpState | null> {
  await settleMvps(db, teamId);
  const [now, history, months] = await Promise.all([
    db.rpc('team_mvp', { p_team: teamId }),
    full ? db.rpc('team_mvp_history', { p_team: teamId, p_limit: HISTORY }) : null,
    full ? db.rpc('team_month_mvps', { p_team: teamId }) : null,
  ]);
  if (now.error || history?.error || months?.error) return null;
  return toMvpState(now.data, history?.data ?? [], months?.data ?? []);
}

/** Grava ou troca o voto. O banco confere a janela, a vaga de quem vota e a de quem recebe. */
export async function writeVote(db: Db, gameId: string, votedId: string): Promise<MvpResult> {
  const { error } = await db.rpc('vote_mvp', { p_game: gameId, p_voted: votedId });
  return error ? { ok: false, msg: mvpError(error.code) } : { ok: true };
}

/**
 * Coroas de uma pessoa, em todos os times. Sem `teamIds` apura os times de quem chama; com eles (página de usuário do
 * admin) apura cada um. Falha de leitura devolve null: o perfil some com a seção.
 */
export async function readPlayerMvps(db: Db, userId: string, teamIds?: readonly string[]): Promise<PlayerMvps | null> {
  if (teamIds) await Promise.all(teamIds.map((id) => settleMvps(db, id)));
  else await settleMvps(db);
  const { data, error } = await db.rpc('player_mvps', { p_user: userId });
  return error ? null : toPlayerMvps(data);
}

/** Quem votou em quem (só o admin recebe), os MVPs apurados e os meses de um time. */
export async function readAdminMvp(db: Db, teamId: string): Promise<AdminMvp | null> {
  await settleMvps(db, teamId);
  const [votes, history, months] = await Promise.all([
    db.rpc('admin_team_mvp_votes', { p_team: teamId, p_limit: ADMIN_GAMES }),
    db.rpc('team_mvp_history', { p_team: teamId, p_limit: HISTORY }),
    db.rpc('team_month_mvps', { p_team: teamId }),
  ]);
  if (votes.error || history.error || months.error) return null;
  return toAdminMvp(votes.data, history.data, months.data);
}
