// Leituras e escritas do jogo e da presença, iguais para o jogador, o dono e o admin (fase 04.2).
// Módulo comum de servidor, sem a diretiva de Server Actions: só páginas e actions que já autenticaram chamam estas
// funções. Vagas, fila, fase e permissão são do banco; o texto do erro dele nunca sai daqui.
import {
  checkGame,
  gameError,
  localValue,
  recentPlaces,
  type GameResult,
  type GameSummary,
  type GameWho,
  type Presence,
  type PresenceResult,
} from './game';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Último jogo do time e, se estiver aberto ou começado, quem respondeu. Uma leitura que falha interrompe a página:
 * mostrar "Nenhum jogo aberto" no lugar do erro faria o time achar que não há jogo.
 */
export async function readGame(db: Db, teamId: string): Promise<{ game: GameSummary | null; list: Presence[] }> {
  const summary = await db.rpc('team_game_summary', { p_team: teamId });
  // Sem erro e sem lista (resposta vazia) também é falha: só uma lista vazia quer dizer "nunca houve jogo".
  if (summary.error || !Array.isArray(summary.data)) throw new Error('jogo: leitura falhou');
  const game = (summary.data as GameSummary[])[0] ?? null;
  if (!game || (game.phase !== 'open' && game.phase !== 'started')) return { game, list: [] };

  const list = await db.rpc('team_game_list', { p_game: game.game_id });
  if (list.error || !Array.isArray(list.data)) throw new Error('jogo: leitura falhou');
  return { game, list: list.data as Presence[] };
}

/** Locais já usados pelo time e se o último jogo foi cancelado (a lista dele foi apagada: não há contagem a mostrar). */
export async function readPlaces(db: Db, teamId: string): Promise<{ places: string[]; cancelled: boolean }> {
  const { data, error } = await db
    .from('team_games')
    .select('place, status')
    .eq('team_id', teamId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error || !data) throw new Error('jogo: leitura falhou');
  return { places: recentPlaces(data.map((g) => g.place as string)), cancelled: data[0]?.status === 'cancelled' };
}

/** Abre o próximo jogo (`gameId` null) ou edita o atual. */
export async function writeGame(
  db: Db,
  teamId: string,
  gameId: string | null,
  form: unknown,
  who: GameWho,
): Promise<GameResult> {
  // O horário que já estava vale mesmo depois do começo: lido do banco, nunca do navegador.
  let current: string | null = null;
  if (gameId !== null) {
    const { data, error } = await db.from('team_games').select('starts_at').eq('id', gameId).eq('team_id', teamId).maybeSingle();
    if (error || !data) return { ok: false, msg: gameError(error ? undefined : '42501', who, 'jogo') };
    current = localValue(new Date(data.starts_at as string));
  }
  const checked = checkGame(form, localValue(new Date()), current);
  if ('msg' in checked) return { ok: false, msg: checked.msg, field: checked.field };

  const { local, place, reserves } = checked.value;
  const fields = { p_local: local, p_place: place, p_reserves: reserves };
  const { error } =
    gameId === null
      ? await db.rpc('open_team_game', { p_team: teamId, ...fields })
      : await db.rpc('update_team_game', { p_game: gameId, ...fields });
  return error ? { ok: false, msg: gameError(error.code, who, 'jogo') } : { ok: true };
}

/** Cancelar apaga a lista de presença e o time vê o aviso; encerrar só faz o jogo contar como passado. */
export async function endGame(db: Db, gameId: string, how: unknown, who: GameWho): Promise<GameResult> {
  if (how !== 'cancelar' && how !== 'encerrar') return { ok: false, msg: gameError(undefined, who, 'jogo') };
  const { error } = await db.rpc(how === 'cancelar' ? 'cancel_team_game' : 'close_team_game', { p_game: gameId });
  return error ? { ok: false, msg: gameError(error.code, who, 'jogo') } : { ok: true };
}

/**
 * Grava a resposta de alguém; `answer` null tira a resposta. Se foi vaga ou espera, quem diz é o banco.
 * `gone` = a pessoa saiu do time enquanto outra marcava por ela.
 */
export async function writePresence(
  db: Db,
  gameId: string,
  userId: string,
  answer: unknown,
  who: GameWho,
): Promise<PresenceResult> {
  if (answer !== 'line' && answer !== 'goal' && answer !== 'out' && answer !== null) {
    return { ok: false, msg: gameError(undefined, who, 'presenca') };
  }
  const { data, error } = await db.rpc('set_game_presence', { p_game: gameId, p_user: userId, p_answer: answer }).single();
  if (error) {
    const msg = gameError(error.code, who, 'presenca');
    const gone = who !== 'jogador' && (error.code === 'P0002' || error.code === '23503');
    return gone ? { ok: false, msg, gone } : { ok: false, msg };
  }
  const { wait, promoted } = data as { wait: number | null; promoted: string[] };
  return { ok: true, wait, promoted };
}
