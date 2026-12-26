// Regras e textos puros do controle de pagamentos (fase 9). Sem imports de runtime: carregado direto pelo Node nos testes.
// Quem pode marcar, o mês que vale e os limites são do banco (20261229). Aqui só há tipos, dinheiro, regras de tela e
// textos fixos em pt-BR: nenhum texto do banco chega à tela.

export type Mode = 'game' | 'monthly';
export type Plan = 'monthly' | 'game';
export type Billing = { mode: Mode; dueDay: number | null; gameCents: number; monthCents: number; pixKey: string | null };
export type PayResult = { ok: true; msg?: string } | { ok: false; msg: string };

export const MAX_GAME_CENTS = 1_000_000;
export const MAX_MONTH_CENTS = 10_000_000;

// ───────── Dinheiro ─────────

/** "12,50", "12.5", "R$ 1.200" ou "12" viram centavos. Vazio vale 0; texto inválido ou acima do limite, null. */
export function parseMoney(raw: unknown, max: number): number | null {
  if (typeof raw !== 'string') return null;
  let s = raw.replace(/^\s*R\$\s*/i, '').trim();
  if (s === '') return 0;
  // Ponto de milhar ("1.200" ou "1.200,50") some; ponto sozinho com 1 ou 2 casas é decimal ("12.5").
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '');
  const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0);
  return cents <= max ? cents : null;
}

/** 1250 → "R$ 12,50"; 120000 → "R$ 1.200,00". */
export function formatMoney(cents: number): string {
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${whole},${String(cents % 100).padStart(2, '0')}`;
}

/** Valor para o campo de edição: "12,50", ou vazio quando é 0. */
export function moneyField(cents: number): string {
  return cents === 0 ? '' : formatMoney(cents).slice(3);
}

// ───────── Formulário de como o time cobra ─────────

export type BillingForm = { mode: Mode | 'off'; dueDay: number | null; gameCents: number; monthCents: number };
export type BillingCheck = { ok: true; value: BillingForm } | { ok: false; msg: string };

export function checkBilling(form: unknown): BillingCheck {
  if (!(form instanceof FormData)) return { ok: false, msg: GENERIC };
  const mode = form.get('mode');
  if (mode === 'off') return { ok: true, value: { mode: 'off', dueDay: null, gameCents: 0, monthCents: 0 } };
  if (mode !== 'game' && mode !== 'monthly') return { ok: false, msg: 'Escolha como o time cobra.' };
  const gameCents = parseMoney(form.get('game'), MAX_GAME_CENTS);
  if (gameCents === null || gameCents === 0) return { ok: false, msg: 'Informe o valor do jogo, como 15 ou 15,50.' };
  let monthCents = 0;
  let dueDay: number | null = null;
  if (mode === 'monthly') {
    const m = parseMoney(form.get('month'), MAX_MONTH_CENTS);
    if (m === null) return { ok: false, msg: 'Valor da mensalidade inválido. Use números, como 80 ou 80,50.' };
    monthCents = m;
    const raw = form.get('due');
    dueDay = typeof raw === 'string' && /^\d{1,2}$/.test(raw.trim()) ? Number(raw.trim()) : null;
    if (dueDay === null || dueDay < 1 || dueDay > 28) return { ok: false, msg: 'O dia limite vai de 1 a 28.' };
  }
  return { ok: true, value: { mode, dueDay, gameCents, monthCents } };
}

// ───────── Quem deve o quê ─────────

/** Plano de quem não tem linha: mensalista. */
export const planOf = (plan: string | null | undefined): Plan => (plan === 'game' ? 'game' : 'monthly');

/** Paga por jogo: sempre, no time por jogo; no mensal, só quem está no plano "por jogo". */
export function paysPerGame(mode: Mode, plan: Plan): boolean {
  return mode === 'game' || plan === 'game';
}

/** Mensalista de um time mensal. */
export function paysMonthly(mode: Mode, plan: Plan): boolean {
  return mode === 'monthly' && plan === 'monthly';
}

export type MonthState = 'paid' | 'late' | 'open';

/** Pago, atrasado (passou o dia limite do mês de hoje sem pagar) ou em aberto. `today` = "AAAA-MM-DD" de Brasília. */
export function monthState(paid: boolean, dueDay: number | null, today: string): MonthState {
  if (paid) return 'paid';
  return dueDay !== null && Number(today.slice(8, 10)) > dueDay ? 'late' : 'open';
}

/** "AAAA-MM-01" do mês de `today`. */
export const monthStart = (today: string): string => `${today.slice(0, 7)}-01`;

export type GameRow = { id: string; name: string; avatar: string | null; played: boolean; paid: boolean; owes: boolean; free?: boolean };

/** Quem deve neste jogo: jogou e paga por jogo e ainda não pagou. */
export function owingCount(rows: GameRow[]): number {
  return rows.filter((r) => r.owes && !r.paid).length;
}

/** Quem está no jogo para marcar: quem deve (jogou e paga por jogo) e quem já tem pagamento marcado. */
export function gameRows(
  mode: Mode,
  members: { id: string; name: string; avatar: string | null; plan: Plan }[],
  rows: { user_id: string; played: boolean; paid: boolean; free?: boolean }[],
): GameRow[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  return rows
    .flatMap((r) => {
      const m = byId.get(r.user_id);
      if (!m) return [];
      // Goleiro isento (regra do time): aparece como "Isento", nunca como devedor.
      const free = r.free === true && r.played && paysPerGame(mode, m.plan);
      const owes = r.played && paysPerGame(mode, m.plan) && !free;
      // Quem não deve e não tem pagamento marcado (mensalista que jogou) não entra na lista do jogo.
      if (!owes && !r.paid && !free) return [];
      return [{ id: m.id, name: m.name, avatar: m.avatar, played: r.played, paid: r.paid, owes, ...(free ? { free } : {}) }];
    })
    .sort((a, b) => Number(a.paid) - Number(b.paid) || a.name.localeCompare(b.name, 'pt-BR'));
}

// ───────── Textos ─────────

const GENERIC = 'Não foi possível salvar agora. Verifique a conexão e tente de novo.';
const OFF = 'O controle de pagamentos ainda não está disponível.';
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['42501', 'Só o dono e os administradores do time controlam os pagamentos.'],
  ['22023', 'Confira os valores e o dia limite e tente de novo.'],
  ['P0002', 'Esse jogador não está mais no time. A lista foi atualizada.'],
  ['23503', 'Esse jogador não está mais no time. A lista foi atualizada.'],
  ['PT410', 'Esse jogo ainda não aconteceu ou foi cancelado.'],
  ['PT414', 'A cobrança desse jogo foi encerrada. Reabra na Gestão para mudar.'],
  ['PGRST202', OFF], // banco sem a migration 20261229
  ['42883', OFF],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function payError(code: string | undefined): string {
  return ERRORS.get(String(code)) ?? GENERIC;
}

export const PAY = {
  title: 'Pagamentos',
  link: 'Pagamentos do time',
  back: 'Voltar ao time',
  off: 'O time ainda não controla pagamentos.',
  offManager: 'Escolha como o time cobra para começar a marcar quem pagou.',
  offline: OFF,
  configTitle: 'Como o time cobra',
  save: 'Salvar',
  saved: 'Cobrança salva.',
  disabled: 'Controle desligado.',
  monthlyTitle: 'Mensalidade',
  gamesTitle: 'Jogos que passaram',
  noGames: 'Nenhum jogo passou ainda. Depois do jogo, a lista de quem pagou aparece aqui.',
  noOwing: 'Ninguém deve este jogo.',
  paid: 'Pago',
  unpaid: 'Falta pagar',
  late: 'Atrasado',
  markPaid: 'Marcar como pago',
  markUnpaid: 'Desmarcar',
  closeBilling: 'Encerrar cobrança',
  reopenBilling: 'Reabrir cobrança',
  closed: 'Cobrança encerrada',
  closedDone: 'Cobrança encerrada.',
  reopenedDone: 'Cobrança reaberta.',
  columnTitle: 'Pagou',
  free: 'Isento',
  freeTitle: 'Goleiro não paga neste time',
  perGame: 'Por jogo',
  monthly: 'Mensalista',
  mine: 'Sua situação',
  pixTitle: 'Chave Pix do time',
  pixSaved: 'Chave Pix salva.',
  pixCleared: 'Chave Pix removida.',
  pixInvalid: 'A chave Pix precisa ter de 3 a 140 caracteres.',
} as const;

/** "Mensal · vence dia 10 · R$ 80,00" / "Por jogo · R$ 15,00". */
export function billingLine(b: Billing): string {
  if (b.mode === 'game') return `Por jogo · ${formatMoney(b.gameCents)}`;
  const parts = ['Mensal', `vence dia ${b.dueDay}`];
  if (b.monthCents > 0) parts.push(formatMoney(b.monthCents));
  parts.push(`jogo avulso: ${formatMoney(b.gameCents)}`);
  return parts.join(' · ');
}

export const owingText = (n: number): string => (n === 0 ? 'Todos pagaram' : n === 1 ? 'falta 1 pagar' : `faltam ${n} pagar`);

export const statusLabel = (s: MonthState): string => (s === 'paid' ? PAY.paid : s === 'late' ? PAY.late : PAY.unpaid);

export function toBilling(row: { mode: string; due_day: number | null; game_cents: number; month_cents: number; pix_key?: string | null } | null): Billing | null {
  if (!row || (row.mode !== 'game' && row.mode !== 'monthly')) return null;
  return { mode: row.mode, dueDay: row.due_day, gameCents: row.game_cents ?? 0, monthCents: row.month_cents ?? 0, pixKey: row.pix_key ?? null };
}

/** "Recebido R$ 160,00 de R$ 240,00 · faltam 4 pagar" (só no mensal com valor definido). */
export function monthSummary(paid: number, total: number, monthCents: number): string {
  return `Recebido ${formatMoney(paid * monthCents)} de ${formatMoney(total * monthCents)} · ${owingText(total - paid)}`;
}

/**
 * Mensagem para o grupo cobrar quem está atrasado, sem nomes de quem já pagou: "@todos" sozinho na primeira linha, o
 * time e o mês, e um nome por linha. O WhatsApp só avisa o grupo quando a menção é escolhida na lista dele; texto
 * pronto chega como texto comum. Por isso o @todos fica no começo e sozinho: é só apagar a palavra e escolher "Todos".
 */
export function lateReminder(team: string, names: readonly string[], month: string): string {
  return `@todos\n${team}: mensalidade de ${month} em atraso:\n${names.join('\n')}\nQuem puder acertar, valeu!`;
}

/** Chave Pix digitada: vazia apaga; de 3 a 140 caracteres vale; fora disso, null. */
export function parsePix(v: unknown): string | null | undefined {
  if (typeof v !== 'string') return undefined;
  const k = v.trim();
  if (k === '') return null;
  return k.length >= 3 && k.length <= 140 ? k : undefined;
}
