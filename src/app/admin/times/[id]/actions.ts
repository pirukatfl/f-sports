'use server';

import { publishError, type InstagramResult } from '@/lib/instagram';
import { disconnect, retryPost } from '@/lib/instagram-write';
import { arrivalError, type ArrivalResult } from '@/lib/arrival';
import { writeArrival, writeNoShow } from '@/lib/arrival-write';
import { rulesError, type RulesResult } from '@/lib/rules';
import { writeTeamRules } from '@/lib/rules-write';
import { CARD_STYLE_DONE, FLAG_DONE, cardStyleError, flagError, normalizeCardStyle, type CardStyle } from '@/lib/card-style';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { NAME_ERROR, RATINGS_GONE, REVOKE_GONE, VOTE_GONE, adminFail, isMissingRpc, isStamp, nameSaved, passBlocked, passLeft, passed, ratingsDeleted, revoked, voteDeleted } from '@/lib/admin-text';
import { DRAW_CLEARED, type DrawSaveResult } from '@/lib/draw';
import { gameError, type GameResult, type PresenceResult } from '@/lib/game';
import { endGame as writeEnd, writeGame, writePresence } from '@/lib/game-write';
import { isUuid, type LineupResult } from '@/lib/lineup';
import { editError, type MediaResult } from '@/lib/media';
import { emptyTrash, removeMedia, signMedia, writeMedia } from '@/lib/media-write';
import { manageGuestError, type GuestResult } from '@/lib/guests';
import { writeGuest, writeGuestAdd, writeGuestLink, writeGuestRemoval } from '@/lib/guests-write';
import { writeLineupTwo, writeManager, writeNumber, writePositions, writeRemoval, writeSlot } from '@/lib/lineup-write';
import { payError, type PayResult, type Plan } from '@/lib/payments';
import { remindPending } from '@/lib/push';
import { writeBilling, writeBillingClosed, writeGamePaid, writeMonthly, writePix, writePlan } from '@/lib/payments-write';
import { classicDone, classicError, gameClassicDone, gameClassicError } from '@/lib/classics';
import { clampScore, scoreDone, scoreError, type Score } from '@/lib/score';
import { cleanName } from '@/lib/profile';
import { ratingsOpenDone } from '@/lib/ratings';
import { teamError, type TeamResult } from '@/lib/team';
import { writeDraw, writeFormation, type AdminTeamRow } from '@/lib/team-write';

// Toda action exportada começa com requireAdmin(): Server Actions são endpoints POST públicos.
// A barreira real está nas funções do banco, que conferem is_admin() de novo.

type Db = Awaited<ReturnType<typeof requireAdmin>>;

/**
 * Qualquer time, por admin_team(): a RLS de `teams` só mostra os times de quem está logado. Ou o time, ou o código que
 * explica por que não veio: 'P0002' = o time não existe (ou o id é inválido); undefined = a leitura falhou (conexão,
 * 5xx), que cai no texto genérico "verifique a conexão" e nunca diz que o time sumiu.
 */
type Found = { team: AdminTeamRow } | { team?: undefined; code: 'P0002' | undefined };

async function anyTeam(supabase: Db, teamId: string): Promise<Found> {
  if (!isUuid(teamId)) return { code: 'P0002' };
  const { data, error } = await supabase.rpc('admin_team', { p_team: teamId }).maybeSingle();
  if (error) return { code: undefined };
  return data ? { team: data as AdminTeamRow } : { code: 'P0002' };
}

/** Depois de cada escrita, com ou sem sucesso: o painel, a página do admin, a do time e "Seus times" leem os dados de agora. */
function refresh(teamId: string) {
  if (!isUuid(teamId)) return;
  revalidatePath('/admin');
  revalidatePath(`/admin/times/${teamId}`);
  revalidatePath(`/times/${teamId}`);
  revalidatePath(`/times/${teamId}/pagamentos`);
  revalidatePath('/admin/times');
  revalidatePath('/times');
}

/** Formação de qualquer time (D-07), com as mesmas regras e textos do dono. */
export async function saveTeamFormation(teamId: string, form: FormData): Promise<TeamResult> {
  const supabase = await requireAdmin();
  const found = await anyTeam(supabase, teamId);
  const result = found.team
    ? await writeFormation(supabase, found.team, form, 'admin')
    : { ok: false, msg: teamError(found.code, 'admin', 'time') };
  refresh(teamId);
  return result;
}

/** Salva o sorteio de qualquer time (D-07). Não muda a escalação. */
export async function saveDraw(teamId: string, mode: unknown, picks: unknown, drawn: unknown): Promise<DrawSaveResult> {
  const supabase = await requireAdmin();
  const found = await anyTeam(supabase, teamId);
  const result = found.team
    ? await writeDraw(supabase, found.team, mode, picks, drawn, 'admin')
    : { ok: false, msg: teamError(found.code, 'admin', 'sorteio') };
  refresh(teamId);
  return result;
}

/** Apaga o último sorteio: o jogador perde a aba Sorteio. Só o painel tem este botão. */
export async function clearDraw(teamId: string): Promise<TeamResult> {
  const supabase = await requireAdmin();
  const found = await anyTeam(supabase, teamId);
  // clear_team_draw não reclama de time que não existe: quem confere é a leitura acima.
  const { error } = found.team ? await supabase.rpc('clear_team_draw', { p_team: found.team.id }) : { error: { code: found.code } };
  refresh(teamId);
  return error ? { ok: false, msg: teamError(error.code, 'admin', 'sorteio') } : { ok: true, msg: DRAW_CLEARED };
}

/** Abre o próximo jogo de qualquer time (`gameId` null) ou edita o atual (D-08), com as mesmas regras e textos do dono. */
export async function saveGame(teamId: string, gameId: string | null, form: unknown): Promise<GameResult> {
  const supabase = await requireAdmin();
  const { team } = await anyTeam(supabase, teamId);
  const result: GameResult =
    team && (gameId === null || isUuid(gameId))
      ? await writeGame(supabase, team.id, gameId, form, 'admin')
      : { ok: false, msg: gameError(undefined, 'admin', 'jogo') };
  refresh(teamId);
  return result;
}

/** Lembrete de presença por aviso no celular para quem ainda não respondeu, em qualquer time. */
export async function remindTeam(teamId: string): Promise<{ ok: true; sent: number } | { ok: false; msg: string }> {
  const supabase = await requireAdmin();
  const { team } = await anyTeam(supabase, teamId);
  return team ? { ok: true, sent: await remindPending(supabase, team.id) } : { ok: false, msg: gameError(undefined, 'admin', 'jogo') };
}

/** Cancela ou encerra o jogo atual de qualquer time (D-08). */
export async function endGame(teamId: string, gameId: string, how: unknown): Promise<GameResult> {
  const supabase = await requireAdmin();
  const { team } = await anyTeam(supabase, teamId);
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
  const { team } = await anyTeam(supabase, teamId);
  const result: PresenceResult =
    team && isUuid(gameId) && isUuid(userId)
      ? await writePresence(supabase, gameId, userId, answer, 'admin')
      : { ok: false, msg: gameError(undefined, 'admin', 'presenca') };
  refresh(teamId);
  return result;
}

/** Cada escrita do elenco: o time vem de admin_team() (a RLS de `teams` não o mostra) e o banco decide o resto. */
async function lineupWrite(
  supabase: Db,
  teamId: string,
  write: () => Promise<LineupResult>,
): Promise<LineupResult> {
  const found = await anyTeam(supabase, teamId);
  const result: LineupResult = found.team ? await write() : { ok: false, error: teamError(found.code, 'admin', 'time') };
  refresh(teamId);
  return result;
}

/** Manda o jogador para uma vaga (1..titulares) ou para o banco (null), no Time A ou no B (D-08). */
export async function moveToSlot(teamId: string, userId: string, slot: number | null, side: 1 | 2 = 1): Promise<LineupResult> {
  const supabase = await requireAdmin();
  return lineupWrite(supabase, teamId, () => writeSlot(supabase, teamId, userId, slot, side, 'admin'));
}

/** Posição principal e as outras de qualquer jogador de qualquer time (D-08). */
export async function setPositions(teamId: string, userId: string, main: string, extra: string[]): Promise<LineupResult> {
  const supabase = await requireAdmin();
  return lineupWrite(supabase, teamId, () => writePositions(supabase, teamId, userId, main, extra, 'admin'));
}

/** Marca ou desmarca um administrador do time em qualquer time (D-14, D-01). O banco confere is_admin() de novo. */
export async function setManager(teamId: string, userId: string, on: boolean): Promise<LineupResult> {
  const supabase = await requireAdmin();
  return lineupWrite(supabase, teamId, () => writeManager(supabase, teamId, userId, on, 'admin'));
}

/** Número de qualquer jogador (1..99; vazio tira). */
export async function setNumber(teamId: string, userId: string, raw: string): Promise<LineupResult> {
  const supabase = await requireAdmin();
  return lineupWrite(supabase, teamId, () => writeNumber(supabase, teamId, userId, raw, 'admin'));
}

/** Tira um jogador do time. O dono nunca sai por aqui (o filtro de role e a policy); passar o time é de outra aba. */
export async function removeMember(teamId: string, userId: string): Promise<{ ok: boolean }> {
  const supabase = await requireAdmin();
  const { team } = await anyTeam(supabase, teamId);
  const result = team ? await writeRemoval(supabase, teamId, userId) : { ok: false };
  refresh(teamId);
  return result;
}

/** Modo 1 time / 2 times do time (teams.lineup_two); o banco recusa voltar a 1 time com titular no Time B. */
export async function setLineupTwo(teamId: string, two: boolean): Promise<LineupResult> {
  const supabase = await requireAdmin();
  return lineupWrite(supabase, teamId, () => writeLineupTwo(supabase, teamId, two, 'admin'));
}

// ───────── Convites (D-08, ADM-03) ─────────

export type InviteResult = {
  ok: boolean;
  msg: string;
  /** O link já não valia: a lista foi atualizada, não é falha. */
  gone?: boolean;
};

/** Os últimos 12 caracteres de um token (uuid em minúsculas, sem hífen): é o que o painel conhece de um link. */
const INVITE_REF = /^[0-9a-f]{12}$/;

/**
 * Revoga um link (`ref`) ou todos os que valem (`ref` null). Quem já entrou fica. O texto vem daqui, nunca do banco.
 * O painel não cria link (D-13): não há action para isso.
 */
export async function revokeInvites(teamId: string, ref: string | null): Promise<InviteResult> {
  const supabase = await requireAdmin();
  if (ref !== null && !(typeof ref === 'string' && INVITE_REF.test(ref))) return { ok: false, msg: adminFail(undefined, 'convite') };
  const found = await anyTeam(supabase, teamId);
  if (!found.team) {
    refresh(teamId);
    return { ok: false, msg: adminFail(found.code, 'convite') };
  }
  const team = found.team;
  const { data, error } = await supabase.rpc('admin_revoke_invites', { p_team: team.id, p_ref: ref });
  // Com ou sem sucesso: a lista da tela pode estar velha.
  refresh(teamId);
  if (error || typeof data !== 'number') return { ok: false, msg: adminFail(error?.code, 'convite') };
  if (data === 0) return { ok: false, gone: true, msg: REVOKE_GONE };
  return { ok: true, msg: revoked(data) };
}

/**
 * "Revogar todos": só os links que a tela mostrava (`refs`), nunca um criado depois (`before` = o created_at do mais
 * novo que a tela viu). Com a 20261219000000_ajustes_admin.sql, uma chamada com p_before decide tudo no banco. Sem ela
 * (o banco responde que a função com p_before não existe), cada link da tela é revogado pelo seu final, com a chamada
 * antiga: o resultado é o mesmo, só que em várias chamadas.
 */
export async function revokeAllInvites(teamId: string, refs: unknown, before: unknown): Promise<InviteResult> {
  const supabase = await requireAdmin();
  const shown = Array.isArray(refs) && refs.length > 0 && refs.length <= 200 && refs.every((r) => typeof r === 'string' && INVITE_REF.test(r)) ? (refs as string[]) : null;
  if (shown === null || !isStamp(before)) return { ok: false, msg: adminFail(undefined, 'convite') };
  const found = await anyTeam(supabase, teamId);
  if (!found.team) {
    refresh(teamId);
    return { ok: false, msg: adminFail(found.code, 'convite') };
  }
  const all = await supabase.rpc('admin_revoke_invites', { p_team: found.team.id, p_ref: null, p_before: before });
  let data: unknown = all.data;
  let failed: { code: string | undefined } | null = all.error;
  if (failed && isMissingRpc(failed.code)) {
    let total = 0;
    failed = null;
    for (const ref of shown) {
      const one = await supabase.rpc('admin_revoke_invites', { p_team: found.team.id, p_ref: ref });
      if (one.error || typeof one.data !== 'number') {
        failed = { code: one.error?.code };
        break;
      }
      total += one.data;
    }
    data = total;
  }
  // Com ou sem sucesso: a lista da tela pode estar velha.
  refresh(teamId);
  if (failed || typeof data !== 'number') return { ok: false, msg: adminFail(failed?.code, 'convite') };
  if (data === 0) return { ok: false, gone: true, msg: REVOKE_GONE };
  return { ok: true, msg: revoked(data) };
}

// ───────── Nome e dono do time (D-08, D-05) ─────────

export type TeamActionResult = { ok: boolean; msg: string };

/** Nome de qualquer time (ADM-02). Texto fixo em pt-BR, nunca o do banco. */
export async function renameTeam(teamId: string, form: FormData): Promise<TeamActionResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId)) return { ok: false, msg: adminFail('P0002', 'time') };
  const name = cleanName(form.get('name'));
  if (!name) return { ok: false, msg: NAME_ERROR };
  const { error } = await supabase.rpc('admin_rename_team', { p_team: teamId, p_name: name });
  refresh(teamId);
  return error ? { ok: false, msg: adminFail(error.code, 'time') } : { ok: true, msg: nameSaved(name) };
}

/**
 * Passa o time para outro jogador do elenco (D-05). Só admin_set_team_owner troca `owner_id` e o papel juntos: aqui
 * nada escreve em `teams` nem em `team_members`. P0002 vale para o time e para a pessoa; quem diz qual é a leitura
 * do time de novo. Em qualquer resultado a página é atualizada: uma recusa quer dizer que o elenco da tela era velho.
 */
export async function passOwner(teamId: string, userId: string): Promise<TeamActionResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(userId)) return { ok: false, msg: adminFail('P0002', 'time') };
  const found = await anyTeam(supabase, teamId);
  if (!found.team) {
    refresh(teamId);
    return { ok: false, msg: adminFail(found.code, 'time') };
  }
  const team = found.team;
  // O nome vem do servidor, nunca da tela: é ele que entra na frase.
  const { data: person } = await supabase.from('profiles').select('name').eq('id', userId).maybeSingle();
  const next = (person as { name: string } | null)?.name ?? 'Esta pessoa';

  const { error } = await supabase.rpc('admin_set_team_owner', { p_team: teamId, p_user: userId });
  refresh(teamId);
  if (!error) return { ok: true, msg: passed(team.name, next) };
  if (error.code === 'P0002') {
    const again = await anyTeam(supabase, teamId);
    return { ok: false, msg: again.team ? passLeft(next) : adminFail(again.code, 'time') };
  }
  if (error.code === 'PT409') return { ok: false, msg: passBlocked(next) };
  return { ok: false, msg: adminFail(error.code, 'time') };
}

// ───────── Notas abertas no time (D-15) ─────────

/**
 * Abre ou fecha as notas de qualquer time (D-01, D-15). Só set_team_ratings_visible grava: aqui nada escreve em `teams`.
 * O time vem de admin_team() e o texto do erro é o de sempre do painel, nunca o do banco. Em qualquer desfecho a
 * página do painel, a do time, "Quem te avaliou" e /avaliar leem o valor de agora.
 */
export async function setRatingsVisible(teamId: string, open: boolean): Promise<TeamResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || typeof open !== 'boolean') return { ok: false, msg: adminFail('P0002', 'time') };
  const found = await anyTeam(supabase, teamId);
  const { error } = found.team
    ? await supabase.rpc('set_team_ratings_visible', { p_team: found.team.id, p_visible: open })
    : { error: { code: found.code } };
  refresh(teamId);
  revalidatePath(`/times/${teamId}/notas`);
  revalidatePath('/avaliar');
  return error ? { ok: false, msg: adminFail(error.code, 'time') } : { ok: true, msg: ratingsOpenDone(open) };
}

/** Clássico de qualquer time (o admin chama a mesma função do dono). Texto de erro fixo. */
export async function setClassic(teamId: string, classicId: string | null): Promise<TeamResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || (classicId !== null && !isUuid(classicId))) return { ok: false, msg: classicError('P0002') };
  const { error } = await supabase.rpc('set_team_classic', { p_team: teamId, p_classic: classicId });
  refresh(teamId);
  return error ? { ok: false, msg: classicError(error.code) } : { ok: true, msg: classicDone(classicId !== null) };
}

/** Marca o jogo de qualquer time como clássico (a mesma função do dono). */
export async function setGameClassic(teamId: string, gameId: string, on: boolean): Promise<TeamResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(gameId) || typeof on !== 'boolean') return { ok: false, msg: gameClassicError('P0002') };
  const { error } = await supabase.rpc('set_game_classic', { p_game: gameId, p_value: on });
  refresh(teamId);
  return error ? { ok: false, msg: gameClassicError(error.code) } : { ok: true, msg: gameClassicDone(on) };
}

/** Grava (ou apaga, com null) o placar do jogo em andamento: dono, administrador do time ou admin, decidido por set_game_score. */
export async function setGameScore(teamId: string, gameId: string, score: Score | null): Promise<TeamResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(gameId)) return { ok: false, msg: scoreError('P0002') };
  const a = score ? clampScore(score.a) : null;
  const b = score ? clampScore(score.b) : null;
  const { error } = await supabase.rpc('set_game_score', { p_game: gameId, p_a: a, p_b: b });
  refresh(teamId);
  return error ? { ok: false, msg: scoreError(error.code) } : { ok: true, msg: scoreDone(score) };
}

// ───────── Apagar o time (D-06) ─────────

/**
 * Apaga um time inteiro (D-06). Quem chama só chega aqui por ConfirmInline. Dá certo: atualiza as listas (a página do
 * time apagado não, porque ela viraria "Página não encontrada" antes da lista) e redireciona, como leaveTeam faz.
 * Dá errado: devolve o texto para ficar no cartão.
 */
export async function deleteTeam(teamId: string): Promise<TeamActionResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId)) return { ok: false, msg: adminFail('P0002', 'apagar') };
  const { error } = await supabase.rpc('admin_delete_team', { p_team: teamId });
  if (error) {
    refresh(teamId);
    return { ok: false, msg: adminFail(error.code, 'apagar') };
  }
  // As fotos e vídeos do time foram para media_trash: saem do Storage agora; o que falhar fica em /admin/midia.
  await emptyTrash(supabase, 10);
  revalidatePath('/admin');
  revalidatePath('/admin/times');
  revalidatePath('/times');
  redirect('/admin/times?ok=apagado');
}

// ───────── Notas com autor (D-07, ADM-04) ─────────

export type RatingsResult = { ok: boolean; msg: string; /** As notas já não existiam: a lista foi atualizada, não é falha. */ gone?: boolean };

/**
 * Apaga todas as notas que `raterId` deu a `ratedId` neste time. Só admin_delete_ratings apaga: aqui nada escreve em
 * `peer_ratings`. Os nomes da frase vêm do banco, nunca da tela. A média muda na hora em quatro lugares: o painel, a
 * página do time, "Avaliar" e "Perfil".
 */
export async function deleteRatings(teamId: string, raterId: string, ratedId: string): Promise<RatingsResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(raterId) || !isUuid(ratedId)) return { ok: false, msg: adminFail(undefined, 'notas') };
  const found = await anyTeam(supabase, teamId);
  if (!found.team) {
    refresh(teamId);
    return { ok: false, msg: adminFail(found.code, 'notas') };
  }
  const team = found.team;
  const { data: people } = await supabase.from('profiles').select('id, name').in('id', [raterId, ratedId]);
  const nameOf = (id: string) => (people as { id: string; name: string }[] | null)?.find((p) => p.id === id)?.name ?? 'Esta pessoa';

  const { data, error } = await supabase.rpc('admin_delete_ratings', { p_team: team.id, p_rater: raterId, p_rated: ratedId });
  // Com ou sem sucesso: a lista da tela pode estar velha.
  refresh(teamId);
  revalidatePath('/avaliar');
  revalidatePath('/perfil');
  if (error || typeof data !== 'number') return { ok: false, msg: adminFail(error?.code, 'notas') };
  if (data === 0) return { ok: false, gone: true, msg: RATINGS_GONE };
  return { ok: true, msg: ratingsDeleted(nameOf(raterId), nameOf(ratedId)) };
}

// ───────── Votos do MVP (D-19) ─────────

export type MvpVoteResult = { ok: boolean; msg: string; /** O voto já não existia: a lista foi atualizada, não é falha. */ gone?: boolean };

/**
 * Apaga o voto de `voterId` no MVP de um jogo. Só admin_delete_mvp_vote apaga; se a votação já fechou, o banco refaz a
 * apuração. Não existe action para escolher um MVP: ele sai só dos votos. Os nomes da frase vêm do banco, nunca da tela.
 */
export async function deleteMvpVote(teamId: string, gameId: string, voterId: string): Promise<MvpVoteResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(gameId) || !isUuid(voterId)) return { ok: false, msg: adminFail(undefined, 'mvp') };
  const found = await anyTeam(supabase, teamId);
  if (!found.team) {
    refresh(teamId);
    return { ok: false, msg: adminFail(found.code, 'mvp') };
  }
  // Antes de apagar: depois, a linha e o nome de quem recebeu o voto já não se leem.
  const { data: vote } = await supabase.from('game_mvp_votes').select('voted_id').eq('game_id', gameId).eq('voter_id', voterId).maybeSingle();
  const votedId = (vote as { voted_id: string } | null)?.voted_id;
  const ids = votedId ? [voterId, votedId] : [voterId];
  const { data: people } = await supabase.from('profiles').select('id, name').in('id', ids);
  const nameOf = (id: string | undefined) => (people as { id: string; name: string }[] | null)?.find((p) => p.id === id)?.name ?? 'Esta pessoa';

  const { data, error } = await supabase.rpc('admin_delete_mvp_vote', { p_game: gameId, p_voter: voterId });
  // Com ou sem sucesso: a lista da tela pode estar velha. Contagens de MVP do perfil mudam com o resultado.
  refresh(teamId);
  revalidatePath('/perfil');
  if (error || typeof data !== 'number') return { ok: false, msg: adminFail(error?.code, 'mvp') };
  if (data === 0) return { ok: false, gone: true, msg: VOTE_GONE };
  return { ok: true, msg: voteDeleted(nameOf(voterId), nameOf(votedId)) };
}

// ───────── Pagamentos (fase 9) ─────────
// Mesmas escritas do dono; a barreira real é is_admin() nas funções do banco.

/** Como qualquer time cobra: por jogo ou mensal; "off" desliga. */
export async function saveBilling(teamId: string, form: FormData): Promise<PayResult> {
  const supabase = await requireAdmin();
  const result = isUuid(teamId) ? await writeBilling(supabase, teamId, form) : { ok: false as const, msg: payError('P0002') };
  refresh(teamId);
  return result;
}

/** Chave Pix de qualquer time. */
export async function savePix(teamId: string, key: unknown): Promise<PayResult> {
  const supabase = await requireAdmin();
  const result = isUuid(teamId) ? await writePix(supabase, teamId, key) : { ok: false as const, msg: payError('P0002') };
  refresh(teamId);
  return result;
}

export async function savePlan(teamId: string, userId: string, plan: Plan): Promise<PayResult> {
  const supabase = await requireAdmin();
  const result = isUuid(teamId) && isUuid(userId) ? await writePlan(supabase, teamId, userId, plan) : { ok: false as const, msg: payError('P0002') };
  refresh(teamId);
  return result;
}

export async function markMonthly(teamId: string, userId: string, paid: boolean): Promise<PayResult> {
  const supabase = await requireAdmin();
  const result = isUuid(teamId) && isUuid(userId) ? await writeMonthly(supabase, teamId, userId, paid) : { ok: false as const, msg: payError('P0002') };
  refresh(teamId);
  return result;
}

export async function markGamePaid(teamId: string, gameId: string, userId: string, paid: boolean): Promise<PayResult> {
  const supabase = await requireAdmin();
  const result =
    isUuid(teamId) && isUuid(gameId) && isUuid(userId.replace(/^g:/, ''))
      ? await writeGamePaid(supabase, gameId, userId, paid)
      : { ok: false as const, msg: payError('P0002') };
  refresh(teamId);
  return result;
}

export async function closeGameBilling(teamId: string, gameId: string, closed: boolean): Promise<PayResult> {
  const supabase = await requireAdmin();
  const result =
    isUuid(teamId) && isUuid(gameId) ? await writeBillingClosed(supabase, gameId, closed) : { ok: false as const, msg: payError('P0002') };
  refresh(teamId);
  return result;
}

// ───────── Fotos e vídeos (fase 10) ─────────

export async function deleteMedia(teamId: string, mediaId: string): Promise<MediaResult> {
  const supabase = await requireAdmin();
  if (!isUuid(mediaId)) return { ok: false, msg: editError('P0002') };
  const result = await removeMedia(supabase, mediaId);
  refresh(teamId);
  return result;
}

export async function editMedia(teamId: string, mediaId: string, caption: string, gameId: string | null): Promise<MediaResult> {
  const supabase = await requireAdmin();
  if (!isUuid(mediaId) || typeof caption !== 'string' || (gameId !== null && !isUuid(gameId))) return { ok: false, msg: editError('22023') };
  const result = await writeMedia(supabase, mediaId, caption, gameId);
  refresh(teamId);
  return result;
}

export async function openMedia(mediaId: string): Promise<string | null> {
  const supabase = await requireAdmin();
  return isUuid(mediaId) ? ((await signMedia(supabase, mediaId))?.url ?? null) : null;
}

// ───────── Instagram (fase 11) ─────────

export async function allowInstagram(teamId: string, allowed: boolean): Promise<InstagramResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId)) return { ok: false, msg: publishError('22023') };
  const { error } = await supabase.rpc('admin_set_instagram', { p_team: teamId, p_allowed: allowed === true });
  refresh(teamId);
  return error ? { ok: false, msg: 'Não foi possível salvar. Tente de novo.' } : { ok: true, msg: 'Salvo.' };
}

export async function dropInstagram(teamId: string): Promise<InstagramResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId)) return { ok: false, msg: publishError('22023') };
  const result = await disconnect(supabase, teamId);
  refresh(teamId);
  return result;
}

export async function retryInstagramPost(teamId: string, postId: string): Promise<InstagramResult> {
  const supabase = await requireAdmin();
  if (!isUuid(postId)) return { ok: false, msg: publishError('22023') };
  const result = await retryPost(supabase, postId);
  refresh(teamId);
  return result;
}

/** Escudo e cores do cartão de qualquer time (a mesma função do dono). */
export async function setCardStyle(teamId: string, style: CardStyle): Promise<TeamResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId)) return { ok: false, msg: cardStyleError('P0002') };
  const s = normalizeCardStyle(style);
  const { error } = await supabase.rpc('set_team_card_style', { p_team: teamId, p_shape: s.shape, p_fill: s.fill, p_edge: s.edge, p_text: s.text });
  refresh(teamId);
  return error ? { ok: false, msg: cardStyleError(error.code) } : { ok: true, msg: CARD_STYLE_DONE };
}

/** Bandeira do time e se aparece no cartão (dono, administrador do time ou admin, decidido por set_team_flag). O arquivo já foi enviado pelo navegador. */
export async function setTeamFlag(teamId: string, url: string | null, show: boolean): Promise<TeamResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || typeof show !== 'boolean' || (url !== null && typeof url !== 'string')) return { ok: false, msg: flagError('P0002') };
  const { error } = await supabase.rpc('set_team_flag', { p_team: teamId, p_url: url, p_show: show });
  refresh(teamId);
  return error ? { ok: false, msg: flagError(error.code) } : { ok: true, msg: FLAG_DONE.set };
}

// ───────── Convidados (fase 13) ─────────

async function guestAction(teamId: string, id: string, write: (db: Db) => Promise<GuestResult>): Promise<GuestResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(id)) return { ok: false, msg: manageGuestError(undefined) };
  const result = await write(supabase);
  refresh(teamId);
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

/** Apaga uma nota rápida (moderação). Só admin_delete_vibe apaga, e só para admin. */
export async function deleteVibe(teamId: string, gameId: string, voterId: string, ratedId: string): Promise<{ ok: boolean; msg: string }> {
  const supabase = await requireAdmin();
  if (![teamId, gameId, voterId, ratedId].every(isUuid)) return { ok: false, msg: 'Não foi possível apagar. Recarregue a página.' };
  const { error } = await supabase.rpc('admin_delete_vibe', { p_game: gameId, p_voter: voterId, p_rated: ratedId });
  refresh(teamId);
  return error ? { ok: false, msg: 'Não foi possível apagar a nota. Tente de novo.' } : { ok: true, msg: 'Nota apagada.' };
}

/** Regras da pelada de qualquer time. */
export async function setRules(teamId: string, form: FormData): Promise<RulesResult> {
  const supabase = await requireAdmin();
  const result = isUuid(teamId) ? await writeTeamRules(supabase, teamId, form) : { ok: false as const, msg: rulesError(undefined) };
  refresh(teamId);
  return result;
}

const isPlayer = (v: unknown): v is string => typeof v === 'string' && isUuid(v.replace(/^g:/, ''));

/** Chegada e falta de qualquer time (as mesmas funções do dono). O admin sempre marca por alguém. */
export async function markArrival(teamId: string, gameId: string, player: string | null, arrived: boolean): Promise<ArrivalResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(gameId) || !isPlayer(player)) return { ok: false, msg: arrivalError('P0002') };
  const result = await writeArrival(supabase, gameId, player, arrived === true);
  refresh(teamId);
  return result;
}

export async function markNoShow(teamId: string, gameId: string, player: string, noShow: boolean): Promise<ArrivalResult> {
  const supabase = await requireAdmin();
  if (!isUuid(teamId) || !isUuid(gameId) || !isPlayer(player)) return { ok: false, msg: arrivalError('P0002') };
  const result = await writeNoShow(supabase, gameId, player, noShow === true);
  refresh(teamId);
  return result;
}
