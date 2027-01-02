// Regras da pelada (fase 16): tipos, formulário, textos e quem espera por causa da prioridade. Sem imports de runtime:
// os testes carregam direto no Node. Quem aplica as regras de verdade é o banco (20270117).

export type Rules = { priority: boolean; priorityHours: number; keeperFree: boolean; lateHours: number; reminders: boolean };
export type RulesResult = { ok: true; msg: string } | { ok: false; msg: string };

export const NO_RULES: Rules = { priority: false, priorityHours: 24, keeperFree: false, lateHours: 0, reminders: true };
export const PRIORITY_HOURS = [6, 12, 24, 48, 72];
export const LATE_HOURS = [0, 1, 2, 3, 6, 12, 24];

/** Linha de team_rules; sem linha, tudo desligado menos os lembretes (20270121). */
export function toRules(row: unknown): Rules {
  if (typeof row !== 'object' || row === null) return NO_RULES;
  const r = row as Record<string, unknown>;
  return {
    priority: r.priority === true,
    priorityHours: Number(r.priority_hours) || 24,
    keeperFree: r.keeper_free === true,
    lateHours: Number(r.late_hours) || 0,
    reminders: r.reminders !== false,
  };
}

const whole = (v: unknown, min: number, max: number) =>
  typeof v === 'string' && /^\d{1,3}$/.test(v) && Number(v) >= min && Number(v) <= max ? Number(v) : null;

/** Formulário das regras, conferido aqui e de novo no banco; null = valor que a tela não oferece. */
export function checkRules(form: unknown): Rules | null {
  if (!(form instanceof FormData)) return null;
  const priorityHours = whole(form.get('priorityHours'), 1, 168);
  const lateHours = whole(form.get('lateHours'), 0, 72);
  if (priorityHours === null || lateHours === null) return null;
  return {
    priority: form.get('priority') === 'on',
    priorityHours,
    keeperFree: form.get('keeperFree') === 'on',
    lateHours,
    reminders: form.get('reminders') === 'on',
  };
}

const FMT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'long',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "quarta, às 20h" ou "sábado, às 19h30", no relógio de Brasília. */
export function shortWhen(iso: string): string {
  const p = new Map(FMT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const minute = p.get('minute') === '00' ? '' : p.get('minute');
  return `${p.get('weekday')!.replace('-feira', '')}, às ${Number(p.get('hour'))}h${minute}`;
}

const before = (startsAt: string, hours: number) => new Date(Date.parse(startsAt) - hours * 3_600_000).toISOString();

/** O que cada regra ligada faz, com a data do próximo jogo quando há um. */
export function ruleExamples(r: Rules, startsAt: string | null): { priority: string; late: string; keeper: string; reminders: string } {
  const at = (hours: number) => (startsAt ? ` No próximo jogo: até ${shortWhen(before(startsAt, hours))}.` : '');
  return {
    priority: `Até ${r.priorityHours} h antes, as vagas são de quem é mensalista. Quem paga por jogo e os convidados esperam.${at(r.priorityHours)}`,
    keeper: 'Quem joga no gol não paga o jogo. No time mensal, quem tem o gol como posição principal também não paga a mensalidade.',
    late: r.lateHours === 0
      ? 'Sem prazo: dá para desistir até a hora do jogo sem registro.'
      : `Quem tem vaga e desiste a menos de ${r.lateHours} h do jogo fica marcado como desistência tardia.${at(r.lateHours)}`,
    reminders: 'O app avisa 24 h antes quem não respondeu e 3 h antes quem vai. Cada pessoa pode desligar no perfil.',
  };
}

type Listed = { user_id: string; wait: number | null; held?: boolean };
type Answered = { user_id: string; regular: boolean; answered_at: string };

/**
 * Marca quem está na espera só por causa da prioridade (e não por falta de vaga): até o prazo, quem não é da casa ou
 * respondeu depois não entra. Convidado ("g:") é sempre "outro". `until` já passado = ninguém.
 */
export function markHeld<T extends Listed>(list: readonly T[], answers: readonly Answered[], until: string | null, now: number): T[] {
  const end = until ? Date.parse(until) : NaN;
  if (!(end > now)) return [...list];
  const regular = new Set(answers.filter((a) => a.regular && Date.parse(a.answered_at) < end).map((a) => a.user_id));
  return list.map((p) => (p.wait && !regular.has(p.user_id) ? { ...p, held: true } : p));
}

const GENERIC = 'Não foi possível salvar agora. Verifique a conexão e tente de novo.';
export function rulesError(code: string | undefined): string {
  if (code === '42501') return 'Só o dono e os administradores do time mudam as regras.';
  if (code === 'PGRST202' || code === '42883') return 'As regras da pelada ainda não estão liberadas no banco.';
  return GENERIC;
}

export const RULES = {
  title: 'Regras da pelada',
  saved: 'Regras salvas.',
  nextGame: 'Com jogo aberto, a prioridade nova vale a partir do próximo jogo.',
  priority: 'Prioridade do mensalista',
  keeper: 'Goleiro não paga',
  late: 'Prazo para desistir',
  reminders: 'Lembretes automáticos',
};
