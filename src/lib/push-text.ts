// Textos dos avisos de jogo. Sem imports de runtime: os testes carregam direto no Node.

export type PushMessage = { title: string; body: string; url: string };

/** "sábado, 27/12, 19:00" no relógio de Brasília, de onde o time joga. */
export function whenLabel(startsAt: string): string {
  const d = new Date(startsAt);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', ...o }).format(d);
  return `${part({ weekday: 'long' })}, ${part({ day: '2-digit', month: '2-digit' })}, ${part({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
}

export const presenceUrl = (teamId: string) => `/times/${teamId}/jogo`;

/** Jogo novo aberto: todo o time recebe. */
export function gameOpenedPush(team: string, teamId: string, startsAt: string, place: string): PushMessage {
  return { title: `${team}: jogo aberto`, body: `${whenLabel(startsAt)} · ${place}. Você vai?`, url: presenceUrl(teamId) };
}

/** Lembrete de quem administra, só para quem ainda não respondeu. */
export function reminderPush(team: string, teamId: string, startsAt: string, place: string): PushMessage {
  return { title: `${team}: você vai no jogo?`, body: `${whenLabel(startsAt)} · ${place}. Falta a sua resposta.`, url: presenceUrl(teamId) };
}

/** Quantos avisos saíram, em texto para o toast de quem lembrou. */
export function remindDone(sent: number): string {
  if (sent === 0) return 'Ninguém para lembrar: quem ainda não respondeu não ligou os avisos.';
  return sent === 1 ? 'Lembrete enviado para 1 pessoa.' : `Lembrete enviado para ${sent} pessoas.`;
}

/** Só caminhos do próprio app abrem ao tocar no aviso. */
export function safePushUrl(url: unknown): string {
  return typeof url === 'string' && /^\/[A-Za-z0-9/_?=&#-]*$/.test(url) && !url.startsWith('//') ? url : '/times';
}
