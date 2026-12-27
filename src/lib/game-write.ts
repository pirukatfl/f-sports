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
import { guestPresences, type Guest } from './guests';
import { notifyGameOpened } from './push';
import { applyRules } from './rules-write';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Vira os jogos semanais que já passaram: do time, ou de todos os times de quem chama. Uma falha (banco sem a migration
 * 20261220, rede) não derruba a página: o jogo passado continua na tela e a próxima leitura tenta de novo.
 */
export async function rollGames(db: Db, teamId?: string): Promise<void> {
  await db.rpc('roll_team_games', teamId ? { p_team: teamId } : {});
}

/**
 * Último jogo do time e, se estiver aberto ou começado, quem respondeu. Uma leitura que falha interrompe a página:
 * mostrar "Nenhum jogo aberto" no lugar do erro faria o time achar que não há jogo.
 */
export async function readGame(db: Db, teamId: string): Promise<{ game: GameSummary | null; list: Presence[]; guests: Guest[] }> {
  await rollGames(db, teamId);
  const summary = await db.rpc('team_game_summary', { p_team: teamId });
  // Sem erro e sem lista (resposta vazia) também é falha: só uma lista vazia quer dizer "nunca houve jogo".
  if (summary.error || !Array.isArray(summary.data)) throw new Error('jogo: leitura falhou');
  const game = (summary.data as GameSummary[])[0] ?? null;
  // O pin vem da tabela (o resumo não o traz). Banco sem a 20270107: a coluna não existe e o jogo segue sem pin.
  if (game) {
    const { data: pin } = await db.from('team_games').select('lat, lng').eq('id', game.game_id).maybeSingle();
    game.lat = (pin?.lat as number | null | undefined) ?? null;
    game.lng = (pin?.lng as number | null | undefined) ?? null;
  }
  if (!game || (game.phase !== 'open' && game.phase !== 'started')) return { game, list: [], guests: [] };

  const list = await db.rpc('team_game_list', { p_game: game.game_id });
  if (list.error || !Array.isArray(list.data)) throw new Error('jogo: leitura falhou');
  const guests = await readGuests(db, game.game_id);
  // A lista da tela leva os convidados junto, com id "g:uuid": vaga, espera e sorteio contam com eles.
  return { game, list: await applyRules(db, game, [...(list.data as Presence[]), ...guestPresences(guests)]), guests };
}

/** Convidados de um jogo (fase 13); nível e pago só chegam a quem administra. Banco sem a migration = nenhum. */
export async function readGuests(db: Db, gameId: string): Promise<Guest[]> {
  const res = await db.rpc('team_game_guests_list', { p_game: gameId });
  if (res.error?.code === 'PGRST202') return [];
  if (res.error || !Array.isArray(res.data)) throw new Error('jogo: leitura falhou');
  const guests = res.data as Guest[];
  if (guests.length === 0) return guests;
  const details = await db.rpc('team_guest_details', { p_game: gameId });
  if (details.error || !Array.isArray(details.data)) throw new Error('jogo: leitura falhou');
  const by = new Map((details.data as { guest_id: string; level: number | null; paid: boolean }[]).map((d) => [d.guest_id, d]));
  return guests.map((g) => ({ ...g, level: by.get(g.guest_id)?.level, paid: by.get(g.guest_id)?.paid }));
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

  const { local, place, reserves, weekly, pin } = checked.value;
  const fields = { p_local: local, p_place: place, p_reserves: reserves };
  const send = (extra: { p_weekly?: boolean }) =>
    gameId === null
      ? db.rpc('open_team_game', { p_team: teamId, ...fields, ...extra })
      : db.rpc('update_team_game', { p_game: gameId, ...fields, ...extra });
  let { data: newId, error } = await send({ p_weekly: weekly });
  // Banco sem a migration 20261220: o jogo avulso continua salvando; o semanal avisa que ainda não dá.
  if (error?.code === 'PGRST202') {
    if (weekly) return { ok: false, msg: 'O jogo semanal ainda não está liberado no banco. Desmarque "Repetir" para salvar.' };
    ({ data: newId, error } = await send({}));
  }
  if (error) return { ok: false, msg: gameError(error.code, who, 'jogo') };
  // Pin do mapa: na edição sempre grava (null tira o pin); no jogo novo só quando há pin. Banco sem a 20270107 ignora.
  const target = gameId ?? (typeof newId === 'string' ? newId : null);
  if (target && (gameId !== null || pin)) {
    const r = await db.rpc('set_game_pin', { p_game: target, p_lat: pin?.lat ?? null, p_lng: pin?.lng ?? null });
    if (r.error && r.error.code !== 'PGRST202' && pin) {
      if (gameId === null) await notifyGameOpened(db, teamId, local, place);
      return { ok: false, msg: 'O jogo foi salvo, mas o pin do mapa não. Edite o jogo para tentar de novo.' };
    }
  }
  // Jogo novo (não edição): avisa quem ligou os avisos. Falha no aviso nunca desfaz o jogo.
  if (gameId === null) await notifyGameOpened(db, teamId, local, place);
  return { ok: true };
}

/** Cancelar apaga a lista de presença e o time vê o aviso; encerrar só faz o jogo contar como passado. */
export async function endGame(db: Db, gameId: string, how: unknown, who: GameWho): Promise<GameResult> {
  if (how !== 'cancelar' && how !== 'encerrar' && how !== 'parar') return { ok: false, msg: gameError(undefined, who, 'jogo') };
  // 'parar' = cancelar e parar de repetir (jogo semanal).
  const fn = how === 'cancelar' ? 'cancel_team_game' : how === 'parar' ? 'cancel_team_game_series' : 'close_team_game';
  const { error } = await db.rpc(fn, { p_game: gameId });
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
