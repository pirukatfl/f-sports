// Regras puras da formação e do tamanho do time (fase 04.1). Sem imports de runtime: carregado direto pelo Node nos testes.
// Usadas pela página do dono, pelo /admin e pelo convite.

/** `moved` = recusado porque a formação do time não é mais a que a tela mostrava. */
export type TeamResult = { ok: boolean; msg: string; moved?: boolean };
export type Who = 'dono' | 'admin';

export const MAX_RESERVES = 30;
export const RESERVES_ERROR = 'Reservas vão de 0 a 30.';
export const CONFIRM_SHRINK = 'Recarregue a página e confirme para diminuir os titulares.';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const starterCount = (n: number) => count(n, 'titular', 'titulares');
const playerCount = (n: number) => count(n, 'jogador', 'jogadores');

/** Reservas digitadas: 0..30; undefined = inválido. Só dígitos ASCII. */
export function parseReserves(v: unknown): number | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!/^[0-9]{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= MAX_RESERVES ? n : undefined;
}

/** Total de jogadores aceitos; null = sem limite (reservas não definidas). */
export function maxPlayers(starters: number, reserves: number | null): number | null {
  return reserves === null ? null : starters + reserves;
}

export function isFull(members: number, max: number | null): boolean {
  return max !== null && members >= max;
}

/** "Total: 8 jogadores (5 titulares + 3 reservas)" */
export function totalText(starters: number, reserves: number): string {
  const rest = reserves === 0 ? ', sem reservas' : ` + ${count(reserves, 'reserva', 'reservas')}`;
  return `Total: ${playerCount(starters + reserves)} (${starterCount(starters)}${rest})`;
}

/** Situação do elenco em relação ao limite. */
export function rosterText(members: number, max: number): string {
  const room = max - members;
  const rest =
    room < 0
      ? 'Ninguém sai, mas ninguém entra até abrir vaga.'
      : room === 0
        ? 'Time cheio.'
        : room === 1
          ? 'Cabe mais 1.'
          : `Cabem mais ${room}.`;
  return `Elenco: ${members} de ${max}. ${rest}`;
}

export function rosterTag(members: number, max: number | null): string {
  return max === null ? `${members} no elenco` : `${members}/${max} no elenco`;
}

export function playersTag(members: number, max: number | null): string {
  return max === null ? playerCount(members) : `${members}/${max} jogadores`;
}

/** Quem está nas vagas que somem com `starters` titulares, da maior vaga para a menor. */
export function benchedBy<T extends { name: string; slot: number | null }>(players: readonly T[], starters: number): T[] {
  return players.filter((p) => (p.slot ?? 0) > starters).sort((a, b) => (b.slot ?? 0) - (a.slot ?? 0));
}

/** "Vão para o banco: Eduardo (slot 5), Caio (slot 4)."; null = ninguém. */
export function benchText(benched: readonly { name: string; slot: number | null }[]): string | null {
  if (benched.length === 0) return null;
  const list = benched.map((p) => `${p.name} (slot ${p.slot})`).join(', ');
  return `${benched.length === 1 ? 'Vai' : 'Vão'} para o banco: ${list}.`;
}

/** Confirmação de "Diminuir titulares". Só faz sentido com alguém nas vagas que somem. */
export function teamShrinkQuestion(next: number, names: readonly string[]): string {
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names.join('');
  return `Diminuir para ${starterCount(next)}? ${list} ${names.length === 1 ? 'vai' : 'vão'} para o banco.`;
}

/** `team` = formação própria do time; null = segue a do esporte. */
export function formationNote(team: string | null, sport: string): string {
  return team === null ? `Formação ${sport}` : `Formação ${team} · padrão ${sport}`;
}

export function formationSaved(formation: string, starters: number): string {
  return `Formação salva: ${formation}, ${starterCount(starters)}.`;
}

export function formationReset(formation: string): string {
  return `Formação de volta ao padrão do esporte: ${formation}.`;
}

/** A formação mudou (pelo dono, pelo admin ou no esporte) enquanto o formulário estava aberto. */
export function formationMoved(formation: string): string {
  return `A formação do time mudou para ${formation}. Confira e salve de novo se quiser trocar.`;
}

export function sizeSaved(max: number | null): string {
  return max === null ? 'Tamanho salvo: sem limite.' : `Tamanho salvo: até ${playerCount(max)}.`;
}

export function inviteFullText(max: number): string {
  return `Este time já tem ${playerCount(max)}, o limite que o dono definiu. Peça para abrir uma vaga e use o mesmo link de novo.`;
}

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// Separado de lineupError: lá, 23514 fala do número da camisa. Map (e não objeto) para que chaves como '__proto__'
// nunca encontrem nada.
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['42501:dono:time', 'Só o dono do time pode mudar a formação e o tamanho.'],
  ['42501:dono:sorteio', 'Só o dono do time pode salvar o sorteio.'],
  ['42501:admin:time', 'Só o admin pode mudar este time.'],
  ['42501:admin:sorteio', 'Só o admin pode mudar este time.'],
  // A vaga não existe mais: a formação diminuiu entre a conferência do app e a gravação. Mesmo texto de DRAW_STALE.
  ['22023:dono:sorteio', 'A formação do time mudou. Sorteie de novo.'],
  ['22023:admin:sorteio', 'A formação do time mudou. Sorteie de novo.'],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function teamError(code: string | undefined, who: Who, what: 'time' | 'sorteio'): string {
  return ERRORS.get(`${code}:${who}:${what}`) ?? GENERIC;
}
