'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BLOCKED_PATH, isBlockedNow } from '@/lib/blocked';
import type { DrawSaveResult } from '@/lib/draw';
import { gameError, type GameResult, type PresenceResult } from '@/lib/game';
import { arrivalError, type ArrivalResult } from '@/lib/arrival';
import { writeArrival, writeNoShow } from '@/lib/arrival-write';
import { rulesError, type RulesResult } from '@/lib/rules';
import { writeTeamRules } from '@/lib/rules-write';
import { endGame as writeEnd, writeGame, writePresence } from '@/lib/game-write';
import { remindPending } from '@/lib/push';
import { createClient } from '@/lib/supabase/server';
import { isUuid, lineupError, positionsError, type LineupResult } from '@/lib/lineup';
import { manageGuestError, type GuestResult } from '@/lib/guests';
import { writeGuest, writeGuestAdd, writeGuestLink, writeGuestRemoval } from '@/lib/guests-write';
import { writeLineupTwo, writeManager, writeNumber, writePositions, writeRemoval, writeSlot } from '@/lib/lineup-write';
import { editError, mediaError, toUploadInput, type MediaResult, type Upload, type UploadInput } from '@/lib/media';
import { finishUpload, removeMedia, signMedia, startUpload, writeMedia } from '@/lib/media-write';
import { mvpError, type MvpResult } from '@/lib/mvp';
import { payError, type PayResult, type Plan } from '@/lib/payments';
import { writeBilling, writeBillingClosed, writeGamePaid, writeMonthly, writePix, writePlan } from '@/lib/payments-write';
import { writeVote } from '@/lib/mvp-write';
import { CARD_STYLE_DONE, FLAG_DONE, cardStyleError, flagError, normalizeCardStyle, type CardStyle } from '@/lib/card-style';
import { classicDone, classicError, gameClassicDone, gameClassicError } from '@/lib/classics';
import { clampScore, scoreDone, scoreError, type Score } from '@/lib/score';
import { SESSION_EXPIRED, ratingsOpenDone, ratingsOpenError } from '@/lib/ratings';
import { vibeError } from '@/lib/vibes';
import { teamError, type TeamResult } from '@/lib/team';
import { writeDraw, writeFormation } from '@/lib/team-write';

/** Autentica antes de olhar qualquer argumento: o isOwner da página não vale (Server Actions são endpoints POST públicos) e o banco decide o resto. */
async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user && (await isBlockedNow(supabase))) redirect(BLOCKED_PATH);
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

/**
 * Posição principal e as outras do jogador. O próprio jogador muda as dele; o dono e os administradores do time, as de
 * qualquer um (decidido em set_member_positions, 42501 nos outros casos).
 */
export async function setPositions(teamId: string, userId: string, main: string, extra: string[]): Promise<LineupResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, error: positionsError('42501') };
  const result = await writePositions(auth.supabase, teamId, userId, main, extra, 'dono');
  refreshTeam(teamId);
  return result;
}

/**
 * O dono ou um administrador do time remove um jogador do time. Ninguém remove a si mesmo por aqui; o filtro de role e a policy
 * só deixam apagar linha de não-dono, e a do administrador do time só apaga jogador comum (0 linhas nos outros casos). As notas do jogador neste time saem junto (cascade). "Sem erro" com 0 linhas não é sucesso.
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

/** O dono marca ou desmarca um jogador como administrador do time (D-14). Quem pode é decidido em set_team_manager. */
export async function setManager(teamId: string, userId: string, on: boolean): Promise<LineupResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, error: lineupError('42501') };
  const result = await writeManager(auth.supabase, teamId, userId, on, 'dono');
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

/**
 * Autentica e lê o time para a formação e o sorteio. Só recusa cedo quem claramente não administra (nem dono nem
 * administrador do time, D-14); quem decide de verdade é set_team_formation / save_team_draw, no banco.
 */
async function managedTeam(teamId: string, what: 'time' | 'sorteio' = 'time') {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: SESSION_EXPIRED };
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);
  if (!isUuid(teamId)) return { error: teamError(undefined, 'dono', what) };
  const { data: team, error } = await supabase
    .from('teams')
    .select('id, sport, formation, owner_id')
    .eq('id', teamId)
    .maybeSingle();
  if (!team) return { error: teamError(error ? undefined : '42501', 'dono', what) };
  if (team.owner_id !== user.id) {
    const { data: me, error: roleError } = await supabase
      .from('team_members')
      .select('role')
      .eq('team_id', teamId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (roleError || me?.role !== 'manager') return { error: teamError(roleError ? undefined : '42501', 'dono', what) };
  }
  return { supabase, team: { id: team.id, sport: team.sport, formation: team.formation } };
}

/** Formação do time (D-01). A permissão de verdade está em set_team_formation; o texto do erro nunca vem do banco. */
export async function saveTeamFormation(teamId: string, form: FormData): Promise<TeamResult> {
  const own = await managedTeam(teamId);
  if (own.error !== undefined) return { ok: false, msg: own.error };
  const result = await writeFormation(own.supabase, own.team, form, 'dono');
  // Em qualquer desfecho: se alguém entrou numa vaga que some, a lista de quem vai para o banco precisa atualizar.
  revalidatePath(`/times/${teamId}`);
  return result;
}

/** Salva o sorteio (D-05). Não muda a escalação. Quem pode salvar é decidido em save_team_draw. */
export async function saveDraw(teamId: string, mode: unknown, picks: unknown, drawn: unknown): Promise<DrawSaveResult> {
  const own = await managedTeam(teamId, 'sorteio');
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

/** Lembrete de presença por aviso no celular, só para quem ainda não respondeu. O banco confere se quem chama administra o time. */
export async function remindTeam(teamId: string): Promise<{ ok: true; sent: number } | { ok: false; msg: string }> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId)) return { ok: false, msg: gameError(undefined, 'dono', 'jogo') };
  return { ok: true, sent: await remindPending(auth.supabase, teamId) };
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

/**
 * Voto no MVP da partida (D-06): um por jogador, trocável até a votação fechar (24 horas depois do jogo). Quem vota nunca é argumento: vote_mvp usa a
 * sessão (active_uid). Janela, vaga de quem vota e de quem recebe, e voto em si mesmo são recusados pelo banco.
 */
export async function voteMvp(teamId: string, gameId: string, votedId: string): Promise<MvpResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId) || !isUuid(votedId)) return { ok: false, msg: mvpError(undefined) };
  const result = await writeVote(auth.supabase, gameId, votedId);
  refreshTeam(teamId);
  return result;
}

/** Nota rápida depois do jogo (fase 15). set_game_vibe confere janela, vagas e voto em si mesmo; a nota é da sessão. */
export async function setVibe(teamId: string, gameId: string, ratedId: string, vibe: number | null): Promise<MvpResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId) || !isUuid(ratedId) || (vibe !== null && ![1, 2, 3].includes(vibe))) {
    return { ok: false, msg: vibeError(undefined) };
  }
  const { error } = await auth.supabase.rpc('set_game_vibe', { p_game: gameId, p_rated: ratedId, p_vibe: vibe });
  if (error) refreshTeam(teamId);
  return error ? { ok: false, msg: vibeError(error.code) } : { ok: true };
}

/**
 * O dono abre ou fecha as notas do time (D-15): com elas abertas, o dono e os administradores do time veem quem deu cada nota.
 * Nada aqui decide quem pode: set_team_ratings_visible recusa quem não é o dono nem admin (42501, também o
 * administrador do time). O texto do erro é fixo, nunca o do banco.
 */
export async function setRatingsVisible(teamId: string, open: boolean): Promise<TeamResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || typeof open !== 'boolean') return { ok: false, msg: ratingsOpenError(undefined) };
  const { error } = await auth.supabase.rpc('set_team_ratings_visible', { p_team: teamId, p_visible: open });
  // Em qualquer desfecho: uma recusa quer dizer que a tela estava velha, e /avaliar diz a verdade sobre quem vê a nota.
  refreshTeam(teamId);
  revalidatePath(`/times/${teamId}/notas`);
  revalidatePath('/avaliar');
  return error ? { ok: false, msg: ratingsOpenError(error.code) } : { ok: true, msg: ratingsOpenDone(open) };
}

/** Clássico do time (dono, administrador do time ou admin, decidido por set_team_classic). Texto de erro fixo. */
export async function setClassic(teamId: string, classicId: string | null): Promise<TeamResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || (classicId !== null && !isUuid(classicId))) return { ok: false, msg: classicError('P0002') };
  const { error } = await auth.supabase.rpc('set_team_classic', { p_team: teamId, p_classic: classicId });
  refreshTeam(teamId);
  return error ? { ok: false, msg: classicError(error.code) } : { ok: true, msg: classicDone(classicId !== null) };
}

/** Marca o jogo como clássico (dono, administrador do time ou admin, decidido por set_game_classic). */
export async function setGameClassic(teamId: string, gameId: string, on: boolean): Promise<TeamResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId) || typeof on !== 'boolean') return { ok: false, msg: gameClassicError('P0002') };
  const { error } = await auth.supabase.rpc('set_game_classic', { p_game: gameId, p_value: on });
  refreshTeam(teamId);
  return error ? { ok: false, msg: gameClassicError(error.code) } : { ok: true, msg: gameClassicDone(on) };
}

/** Grava (ou apaga, com null) o placar do jogo em andamento: dono, administrador do time ou admin, decidido por set_game_score. */
export async function setGameScore(teamId: string, gameId: string, score: Score | null): Promise<TeamResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId)) return { ok: false, msg: scoreError('P0002') };
  const a = score ? clampScore(score.a) : null;
  const b = score ? clampScore(score.b) : null;
  const { error } = await auth.supabase.rpc('set_game_score', { p_game: gameId, p_a: a, p_b: b });
  refreshTeam(teamId);
  return error ? { ok: false, msg: scoreError(error.code) } : { ok: true, msg: scoreDone(score) };
}

// ───────── Pagamentos (fase 9) ─────────
// Quem pode marcar é decidido no banco (dono, administrador do time ou admin); aqui só autentica e confere os formatos.

/** Em qualquer desfecho: uma recusa quer dizer que a tela estava velha. */
function refreshPay(teamId: string) {
  if (isUuid(teamId)) revalidatePath(`/times/${teamId}`); // os pagamentos moram na aba Gestão
}

/** Como o time cobra: por jogo ou mensal, valores e dia limite; "off" desliga. */
export async function saveBilling(teamId: string, form: FormData): Promise<PayResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId)) return { ok: false, msg: payError('42501') };
  const result = await writeBilling(auth.supabase, teamId, form);
  refreshPay(teamId);
  return result;
}

/** Chave Pix do time. */
export async function savePix(teamId: string, key: unknown): Promise<PayResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId)) return { ok: false, msg: payError('42501') };
  const result = await writePix(auth.supabase, teamId, key);
  refreshPay(teamId);
  return result;
}

/** Mensalista ou por jogo, um jogador de cada vez. */
export async function savePlan(teamId: string, userId: string, plan: Plan): Promise<PayResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(userId)) return { ok: false, msg: payError(undefined) };
  const result = await writePlan(auth.supabase, teamId, userId, plan);
  refreshPay(teamId);
  return result;
}

/** Marca ou desmarca a mensalidade do mês de hoje de um jogador. */
export async function markMonthly(teamId: string, userId: string, paid: boolean): Promise<PayResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(userId)) return { ok: false, msg: payError(undefined) };
  const result = await writeMonthly(auth.supabase, teamId, userId, paid);
  refreshPay(teamId);
  return result;
}

/** Marca ou desmarca o pagamento de um jogo que passou, de um jogador. */
export async function markGamePaid(teamId: string, gameId: string, userId: string, paid: boolean): Promise<PayResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId) || !isUuid(userId.replace(/^g:/, ''))) return { ok: false, msg: payError(undefined) };
  const result = await writeGamePaid(auth.supabase, gameId, userId, paid);
  refreshPay(teamId);
  return result;
}

/** Encerra ou reabre a cobrança de um jogo que passou (o banco recusa marcar "pagou" depois de encerrada). */
export async function closeGameBilling(teamId: string, gameId: string, closed: boolean): Promise<PayResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(gameId)) return { ok: false, msg: payError(undefined) };
  const result = await writeBillingClosed(auth.supabase, gameId, closed);
  refreshPay(teamId);
  return result;
}

// ───────── Álbum do time (fase 10) ─────────

function refreshAlbum(teamId: string) {
  if (isUuid(teamId)) revalidatePath(`/times/${teamId}/fotos`);
}

/** Reserva o espaço e devolve os endereços de envio. Quem pode é do banco. */
export async function beginMedia(teamId: string, input: UploadInput): Promise<Upload> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: mediaError('42501') };
  const checked = toUploadInput(input);
  if (!isUuid(teamId) || !checked) return { ok: false, msg: mediaError('22023') };
  return startUpload(auth.supabase, teamId, checked);
}

export async function finishMedia(teamId: string, mediaId: string): Promise<MediaResult> {
  const auth = await signedIn();
  if (!auth || !isUuid(mediaId)) return { ok: false, msg: mediaError('42501') };
  const result = await finishUpload(auth.supabase, mediaId);
  refreshAlbum(teamId);
  return result;
}

export async function deleteMedia(teamId: string, mediaId: string): Promise<MediaResult> {
  const auth = await signedIn();
  if (!auth || !isUuid(mediaId)) return { ok: false, msg: editError('42501') };
  const result = await removeMedia(auth.supabase, mediaId);
  refreshAlbum(teamId);
  return result;
}

export async function editMedia(teamId: string, mediaId: string, caption: string, gameId: string | null): Promise<MediaResult> {
  const auth = await signedIn();
  if (!auth || !isUuid(mediaId)) return { ok: false, msg: editError('42501') };
  if (typeof caption !== 'string' || (gameId !== null && !isUuid(gameId))) return { ok: false, msg: editError('22023') };
  const result = await writeMedia(auth.supabase, mediaId, caption, gameId);
  refreshAlbum(teamId);
  return result;
}

/** Endereço assinado do arquivo de um item: a RLS decide se a pessoa o vê. */
export async function openMedia(mediaId: string): Promise<string | null> {
  const auth = await signedIn();
  if (!auth || !isUuid(mediaId)) return null;
  return (await signMedia(auth.supabase, mediaId))?.url ?? null;
}

/** Envio que falhou no meio: tira a reserva para não ocupar espaço. */
export async function cancelMedia(teamId: string, mediaId: string): Promise<MediaResult> {
  return deleteMedia(teamId, mediaId);
}

/** Escudo e cores do cartão do jogador (dono, administrador do time ou admin, decidido por set_team_card_style). */
export async function setCardStyle(teamId: string, style: CardStyle): Promise<TeamResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId)) return { ok: false, msg: cardStyleError('P0002') };
  const s = normalizeCardStyle(style);
  const { error } = await auth.supabase.rpc('set_team_card_style', { p_team: teamId, p_shape: s.shape, p_fill: s.fill, p_edge: s.edge, p_text: s.text });
  refreshTeam(teamId);
  return error ? { ok: false, msg: cardStyleError(error.code) } : { ok: true, msg: CARD_STYLE_DONE };
}

/** Bandeira do time e se aparece no cartão (dono, administrador do time ou admin, decidido por set_team_flag). O arquivo já foi enviado pelo navegador. */
export async function setTeamFlag(teamId: string, url: string | null, show: boolean): Promise<TeamResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || typeof show !== 'boolean' || (url !== null && typeof url !== 'string')) return { ok: false, msg: flagError('P0002') };
  const { error } = await auth.supabase.rpc('set_team_flag', { p_team: teamId, p_url: url, p_show: show });
  refreshTeam(teamId);
  return error ? { ok: false, msg: flagError(error.code) } : { ok: true, msg: FLAG_DONE.set };
}

// ───────── Convidados (fase 13). Quem pode mexer é decidido no banco. ─────────

async function guestAction(teamId: string, id: string, write: (db: Awaited<ReturnType<typeof createClient>>) => Promise<GuestResult>): Promise<GuestResult> {
  const auth = await signedIn();
  if (!auth) return { ok: false, msg: SESSION_EXPIRED };
  if (!isUuid(teamId) || !isUuid(id)) return { ok: false, msg: manageGuestError(undefined) };
  const result = await write(auth.supabase);
  refreshGame(teamId);
  return result;
}

export async function addGuest(teamId: string, gameId: string, name: string, answer: string, level: number) {
  return guestAction(teamId, gameId, (db) => writeGuestAdd(db, gameId, name, answer, level));
}

export async function updateGuest(teamId: string, guestId: string, name: string, answer: string, level: number) {
  return guestAction(teamId, guestId, (db) => writeGuest(db, guestId, name, answer, level));
}

export async function removeGuest(teamId: string, guestId: string) {
  return guestAction(teamId, guestId, (db) => writeGuestRemoval(db, guestId));
}

export async function setGuestLink(teamId: string, active: boolean, rotate: boolean) {
  return guestAction(teamId, teamId, (db) => writeGuestLink(db, teamId, active, rotate));
}

/** Regras da pelada (dono, administrador do time ou admin, decidido por set_team_rules). */
export async function setRules(teamId: string, form: FormData): Promise<RulesResult> {
  const auth = await signedIn();
  if (!auth || !isUuid(teamId)) return { ok: false, msg: rulesError('42501') };
  const result = await writeTeamRules(auth.supabase, teamId, form);
  refreshGame(teamId);
  return result;
}

/** "g:<uuid>" (convidado), uuid, ou null = a própria pessoa. */
const isPlayer = (v: unknown): v is string | null => v === null || (typeof v === 'string' && isUuid(v.replace(/^g:/, '')));

/** Chegada (o próprio jogador, ou quem administra por qualquer um; o banco confere a janela). */
export async function markArrival(teamId: string, gameId: string, player: string | null, arrived: boolean): Promise<ArrivalResult> {
  const auth = await signedIn();
  if (!auth || !isUuid(teamId) || !isUuid(gameId) || !isPlayer(player)) return { ok: false, msg: arrivalError('42501') };
  const result = await writeArrival(auth.supabase, gameId, player, arrived === true);
  refreshGame(teamId);
  return result;
}

/** Falta, um por um (dono, administrador do time ou admin). */
export async function markNoShow(teamId: string, gameId: string, player: string, noShow: boolean): Promise<ArrivalResult> {
  const auth = await signedIn();
  if (!auth || !isUuid(teamId) || !isUuid(gameId) || player === null || !isPlayer(player)) return { ok: false, msg: arrivalError('42501') };
  const result = await writeNoShow(auth.supabase, gameId, player, noShow === true);
  refreshGame(teamId);
  return result;
}
