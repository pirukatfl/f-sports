// Chegada e faltas (fase 16): tipos e textos. Sem imports de runtime. As janelas de verdade são do banco.

export type Mark = { player: string; arrived_at: string | null; no_show: boolean; late_out: boolean };
export type ArrivalResult = { ok: true; msg: string } | { ok: false; msg: string };
export type ArrivalData = {
  gameId: string;
  /** Quem tem vaga no jogo; convidado com id "g:uuid" e o nome do convidado. */
  confirmed: { id: string; name?: string }[];
  marks: Mark[];
  /** Calculados no servidor: o próprio jogador ainda pode marcar; o jogo já começou (dá para marcar falta). */
  selfOpen: boolean;
  started: boolean;
};

const HOUR = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** "19h52" */
export const arrivalTime = (iso: string) => HOUR.format(new Date(iso)).replace(':', 'h');

/** Quem chegou, na ordem de chegada. */
export function arrivalOrder(marks: readonly Mark[]): Mark[] {
  return marks
    .filter((m) => m.arrived_at !== null)
    .sort((a, b) => Date.parse(a.arrived_at!) - Date.parse(b.arrived_at!));
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "1 falta e 2 desistências tardias"; vazio quando não há nada. */
export function absenceText(noShows: number, lateOuts: number): string {
  return [
    ...(noShows ? [count(noShows, 'falta', 'faltas')] : []),
    ...(lateOuts ? [count(lateOuts, 'desistência tardia', 'desistências tardias')] : []),
  ].join(' e ');
}

export function arrivalError(code: string | undefined): string {
  if (code === 'PT410') return 'A chegada não está aberta para este jogo.';
  if (code === 'P0002') return 'Essa pessoa não tem vaga neste jogo.';
  if (code === '42501') return 'Você não pode marcar isso neste time.';
  return 'Não foi possível salvar agora. Verifique a conexão e tente de novo.';
}
