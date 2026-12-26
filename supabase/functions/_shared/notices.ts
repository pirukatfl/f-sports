// Textos dos avisos automáticos (fase 16) e o que fazer depois do envio. Sem imports: roda na Edge Function e no Node.

export type Notice = {
  id: number;
  kind: 'lembrete24' | 'lembrete3' | 'vaga' | 'grupo';
  team_id: string;
  team_name: string;
  starts_at: string;
  place: string;
  waiting: number;
  late_until: string | null;
  endpoint: string | null;
  p256dh: string | null;
  auth: string | null;
};

const parts = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hourCycle: 'h23', ...o }).format(new Date(iso));

/** "19h" ou "19h30" no relógio de Brasília. */
function hour(iso: string): string {
  const [h, m] = parts(iso, { hour: '2-digit', minute: '2-digit' }).split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

const when = (iso: string) =>
  `${parts(iso, { weekday: 'long' })}, ${parts(iso, { day: '2-digit', month: '2-digit' })}, ${hour(iso)}`;

export function noticeMessage(n: Notice, now: Date = new Date()): { title: string; body: string; url: string } {
  const url = `/times/${n.team_id}/jogo`;
  const game = `${when(n.starts_at)} · ${n.place}`;
  if (n.kind === 'lembrete24') return { title: `${n.team_name}: você vai no jogo?`, body: `${game}. Falta a sua resposta.`, url };
  if (n.kind === 'grupo') return { title: `${n.team_name}: mande a lista no grupo`, body: `${game}. Toque para abrir o jogo e enviar.`, url };
  if (n.kind === 'vaga') return { title: `${n.team_name}: abriu vaga`, body: `Você está dentro. ${game}.`, url };
  // 3 horas antes: o que acontece se a pessoa faltar.
  const until = n.late_until && new Date(n.late_until) > now ? `avise até as ${hour(n.late_until)}` : 'avise agora no app';
  const queue = n.waiting === 0 ? '.' : n.waiting === 1 ? ': 1 pessoa está na espera.' : `: ${n.waiting} pessoas estão na espera.`;
  return { title: `${n.team_name}: hoje às ${hour(n.starts_at)}`, body: `Você está dentro. Se não puder, ${until}${queue}`, url };
}

/** Uma entrada por aviso, com os aparelhos da pessoa (o banco devolve uma linha por aparelho). */
export function byNotice(rows: Notice[]): { notice: Notice; devices: Notice[] }[] {
  const out = new Map<number, { notice: Notice; devices: Notice[] }>();
  for (const r of rows) {
    const e = out.get(r.id) ?? { notice: r, devices: [] };
    if (r.endpoint) e.devices.push(r);
    out.set(r.id, e);
  }
  return [...out.values()];
}

/** Sem aparelho, entregue a algum, ou só havia aparelho morto: não há o que tentar de novo. */
export const noticeDone = (devices: number, sent: number, gone: number) => sent > 0 || devices === gone;
