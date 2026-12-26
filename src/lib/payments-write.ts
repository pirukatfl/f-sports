// Leituras e escritas dos pagamentos do time, iguais para o jogador, o dono e o admin (fase 9).
// Módulo comum de servidor, sem a diretiva de Server Actions: só páginas e actions que já autenticaram chamam estas
// funções. Quem pode marcar é do banco (20261229); o texto do erro dele nunca sai daqui.
import { gameDate, localValue } from './game';
import {
  PAY,
  checkBilling,
  parsePix,
  gameRows,
  monthStart,
  payError,
  planOf,
  toBilling,
  type Billing,
  type GameRow,
  type PayResult,
  type Plan,
} from './payments';
import type { PayColumn } from '@/components/useRosterPay';
import type { createClient } from './supabase/server';
import { readGuests } from './game-write';
import { readTeamRules } from './rules-write';
import { guestIdOf, guestKey, guestLabel, isGuestKey } from './guests';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Jogos passados mostrados na tela (sem paginação). */
const GAMES = 6;

/** exempt = goleiro de posição principal num time que isenta o goleiro: não paga a mensalidade (D-06). */
export type PayMember = { id: string; name: string; avatar: string | null; plan: Plan; monthPaid: boolean; position?: string | null; exempt?: boolean };
export type PayGame = { id: string; label: string; closed: boolean; rows: GameRow[] };
export type PaymentsData = {
  billing: Billing | null;
  /** "AAAA-MM-01" do mês de hoje (Brasília) e o dia de hoje. */
  month: string;
  today: string;
  members: PayMember[];
  games: PayGame[];
  keeperFree?: boolean;
};

/** Falha de leitura com a etapa e o código SQLSTATE/PostgREST (nunca o texto do banco): vai para o log e para a tela. */
export class PaymentsReadError extends Error {
  constructor(readonly step: string, readonly code: string | undefined) {
    super(`pagamentos: leitura falhou (${step}, ${code ?? 'sem código'})`);
  }
}
function readFailed(step: string, code: string | undefined): PaymentsReadError {
  const e = new PaymentsReadError(step, code);
  console.error(e.message);
  return e;
}

/** Jogos que já começaram e não foram cancelados, do mais novo ao mais antigo, com a cobrança encerrada ou não (20270111). */
async function readPastGames(db: Db, teamId: string) {
  const base = () =>
    db.from('team_games').select('id, starts_at, billing_closed_at').eq('team_id', teamId).neq('status', 'cancelled')
      .lte('starts_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(GAMES);
  const res = await base();
  if (res.error?.code === '42703') {
    // Banco sem a migration 20270111: nenhuma cobrança está encerrada.
    const old = await db.from('team_games').select('id, starts_at').eq('team_id', teamId).neq('status', 'cancelled')
      .lte('starts_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(GAMES);
    return { error: old.error, data: (old.data ?? []).map((g) => ({ id: g.id as string, starts_at: g.starts_at as string, closed: false })) };
  }
  return { error: res.error, data: (res.data ?? []).map((g) => ({ id: g.id as string, starts_at: g.starts_at as string, closed: g.billing_closed_at != null })) };
}

/**
 * Tudo da tela de pagamentos. Quem não administra recebe só as próprias linhas (RLS e team_game_payments), então a
 * mesma leitura serve ao jogador. Devolve null se o banco ainda não tem a migration 20261229; qualquer outra falha
 * interrompe a página: mostrar "ninguém deve" no lugar do erro faria o time achar que está tudo pago.
 */
export async function readPayments(db: Db, teamId: string): Promise<PaymentsData | null> {
  const today = localValue(new Date()).slice(0, 10);
  const month = monthStart(today);
  let billingRes = await db.from('team_billing').select('mode, due_day, game_cents, month_cents, pix_key').eq('team_id', teamId).maybeSingle();
  // Banco sem a migration 20270104 (chave Pix): lê sem a coluna.
  if (billingRes.error?.code === '42703') {
    billingRes = (await db.from('team_billing').select('mode, due_day, game_cents, month_cents').eq('team_id', teamId).maybeSingle()) as typeof billingRes;
  }
  if (billingRes.error?.code === 'PGRST205' || billingRes.error?.code === '42P01') return null;
  if (billingRes.error) throw readFailed('cobranca', billingRes.error.code);
  const billing = toBilling(billingRes.data);

  const rules = await readTeamRules(db, teamId);
  const [membersRes, plansRes, paidRes, gamesRes] = await Promise.all([
    db
      .from('team_members')
      .select('user_id, position, profiles!team_members_user_id_fkey(name, avatar_url)')
      .eq('team_id', teamId)
      .order('joined_at')
      .order('user_id'),
    db.from('team_member_billing').select('user_id, plan').eq('team_id', teamId),
    db.from('monthly_payments').select('user_id').eq('team_id', teamId).eq('month', month),
    // Só jogos que já começaram e não foram cancelados: os outros ainda não têm o que cobrar.
    readPastGames(db, teamId),
  ]);
  if (membersRes.error) throw readFailed('elenco', membersRes.error.code);
  if (plansRes.error) throw readFailed('planos', plansRes.error.code);
  if (paidRes.error) throw readFailed('mensalidades', paidRes.error.code);
  if (gamesRes.error) throw readFailed('jogos', gamesRes.error.code);

  const plans = new Map(plansRes.data.map((p) => [p.user_id as string, planOf(p.plan as string)]));
  const paid = new Set(paidRes.data.map((p) => p.user_id as string));
  const members: PayMember[] = membersRes.data
    .map((m) => {
      const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
      const id = m.user_id as string;
      return { id, name: prof?.name ?? '?', avatar: prof?.avatar_url ?? null, plan: plans.get(id) ?? 'monthly', monthPaid: paid.has(id), position: m.position as string | null };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

  // Sem cobrança ligada não há o que listar por jogo.
  const lists = billing
    ? await Promise.all(gamesRes.data.map((g) => db.rpc('team_game_payments', { p_game: g.id as string })))
    : [];
  const badList = lists.find((l) => l.error || !Array.isArray(l.data));
  if (badList) throw readFailed('jogo', badList.error?.code);
  // Convidado com vaga paga por jogo, no time por jogo e no mensal (D-10).
  const names = new Map(members.map((m) => [m.id, m.name]));
  const guestRows = billing
    ? await Promise.all(
        gamesRes.data.map(async (g) =>
          (await readGuests(db, g.id as string))
            .filter((x) => x.wait === 0 || x.paid)
            .map((x) => {
              const by = x.added_by ? names.get(x.added_by) : undefined;
              const name = by ? `${x.name} (conv. de ${by.split(' ')[0]})` : guestLabel(x.name);
              return { id: guestKey(x.guest_id), name, avatar: null, played: x.wait === 0, paid: x.paid === true, owes: x.wait === 0 };
            }),
        ),
      )
    : [];
  const games: PayGame[] = billing
    ? gamesRes.data.map((g, i) => ({
        id: g.id as string,
        label: gameDate(g.starts_at as string),
        closed: g.closed,
        rows: [
          ...gameRows(billing.mode, members, (lists[i].data ?? []) as { user_id: string; played: boolean; paid: boolean; free?: boolean }[]),
          ...guestRows[i],
        ],
      }))
    : [];
  return { billing, month, today, members, games, keeperFree: rules?.keeperFree === true };
}

/** Goleiro de posição principal num time que isenta o goleiro não paga a mensalidade (D-06). */
export function exemptKeepers(data: PaymentsData | null, gkKey: string | null): PaymentsData | null {
  if (!data?.keeperFree || gkKey === null) return data;
  return { ...data, members: data.members.map((m) => ({ ...m, exempt: m.position === gkKey })) };
}

const fail = (code: string | undefined): PayResult => ({ ok: false, msg: payError(code) });

/** Como o time cobra (ou desliga). `form` vem do navegador: conferido aqui, e de novo no banco. */
export async function writeBilling(db: Db, teamId: string, form: unknown): Promise<PayResult> {
  const checked = checkBilling(form);
  if (!checked.ok) return checked;
  const v = checked.value;
  const { error } = await db.rpc('set_team_billing', {
    p_team: teamId,
    p_mode: v.mode,
    p_due_day: v.dueDay,
    p_game_cents: v.gameCents,
    p_month_cents: v.monthCents,
  });
  return error ? fail(error.code) : { ok: true, msg: v.mode === 'off' ? PAY.disabled : PAY.saved };
}

/** Chave Pix do time (vazia apaga). Só quem administra; o banco decide. */
export async function writePix(db: Db, teamId: string, key: unknown): Promise<PayResult> {
  const pix = parsePix(key);
  if (pix === undefined) return { ok: false, msg: PAY.pixInvalid };
  const { error } = await db.rpc('set_team_pix', { p_team: teamId, p_key: pix });
  return error ? fail(error.code) : { ok: true, msg: pix === null ? PAY.pixCleared : PAY.pixSaved };
}

/** Mensalista ou por jogo. */
export async function writePlan(db: Db, teamId: string, userId: string, plan: unknown): Promise<PayResult> {
  if (plan !== 'monthly' && plan !== 'game') return fail('22023');
  const { error } = await db.rpc('set_member_plan', { p_team: teamId, p_user: userId, p_plan: plan });
  return error ? fail(error.code) : { ok: true };
}

/** Pagou (ou não) a mensalidade do mês de hoje. O mês é sempre o de Brasília, nunca um argumento do navegador. */
export async function writeMonthly(db: Db, teamId: string, userId: string, paid: unknown): Promise<PayResult> {
  if (typeof paid !== 'boolean') return fail('22023');
  const month = monthStart(localValue(new Date()).slice(0, 10));
  const { error } = await db.rpc('set_monthly_paid', { p_team: teamId, p_user: userId, p_month: month, p_paid: paid });
  return error ? fail(error.code) : { ok: true };
}

/** Encerra ou reabre a cobrança de um jogo que passou. Encerrada, o banco recusa marcar ou desmarcar "pagou". */
export async function writeBillingClosed(db: Db, gameId: string, closed: unknown): Promise<PayResult> {
  if (typeof closed !== 'boolean') return fail('22023');
  const { error } = await db.rpc('set_game_billing_closed', { p_game: gameId, p_closed: closed });
  return error ? fail(error.code) : { ok: true, msg: closed ? PAY.closedDone : PAY.reopenedDone };
}

/** Pagou (ou não) um jogo que passou. */
export async function writeGamePaid(db: Db, gameId: string, userId: string, paid: unknown): Promise<PayResult> {
  if (typeof paid !== 'boolean') return fail('22023');
  const { error } = isGuestKey(userId)
    ? await db.rpc('set_guest_paid', { p_guest: guestIdOf(userId), p_paid: paid })
    : await db.rpc('set_game_paid', { p_game: gameId, p_user: userId, p_paid: paid });
  return error ? fail(error.code) : { ok: true };
}

/**
 * Coluna "Pagou" do elenco (só quem administra): o último jogo que já começou e não foi cancelado, mesmo com o próximo jogo
 * já aberto. Quem paga por jogo e jogou tem caixa; mensalista no time mensal aparece como "Mensal"; quem não jogou, sem caixa.
 * Sem cobrança ligada ou sem jogo passado, não há coluna.
 */
export function buildPayColumn(
  data: PaymentsData | null,
  teamId: string,
  actions: Pick<PayColumn, 'mark' | 'close'>,
): PayColumn | undefined {
  const last = data?.billing ? data.games[0] : undefined;
  if (!data || !data.billing || !last) return undefined;
  const mode = data.billing.mode;
  return {
    teamId,
    game: { id: last.id, label: last.label, closed: last.closed },
    rows: data.members.map((m) => {
      const row = last.rows.find((r) => r.id === m.id);
      const state = row ? (row.free && !row.paid ? 'free' : 'owes') : mode === 'monthly' && m.plan === 'monthly' ? 'monthly' : 'none';
      return { id: m.id, state, paid: row?.paid ?? false };
    }),
    older: data.games.slice(1).filter((g) => !g.closed && g.rows.some((r) => r.owes && !r.paid)).length,
    ...actions,
  };
}
