// Regras puras da formação do time (fase 04.1). Sem imports de runtime: carregado direto pelo Node nos testes.
// Usadas pela página do dono e pelo /admin. O elenco não tem limite (fase 04.2).

/** `moved` = recusado porque a formação do time não é mais a que a tela mostrava. */
export type TeamResult = { ok: boolean; msg: string; moved?: boolean };
export type Who = 'dono' | 'admin';

export const CONFIRM_SHRINK = 'Recarregue a página e confirme para diminuir os titulares.';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const starterCount = (n: number) => count(n, 'titular', 'titulares');

export function rosterTag(members: number): string {
  return `${members} no elenco`;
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

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// Separado de lineupError: lá, 23514 fala do número da camisa. Map (e não objeto) para que chaves como '__proto__'
// nunca encontrem nada.
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['42501:dono:time', 'Só o dono e os administradores do time podem mudar a formação.'],
  ['42501:dono:sorteio', 'Só o dono e os administradores do time podem salvar o sorteio.'],
  ['42501:admin:time', 'Só o admin pode mudar este time.'],
  ['42501:admin:sorteio', 'Só o admin pode mudar este time.'],
  // A formação mudou entre a conferência do app e a gravação (PT409) ou a vaga não existe mais. Mesmo texto de DRAW_STALE.
  ['PT409:dono:sorteio', 'A formação do time mudou. Sorteie de novo.'],
  ['PT409:admin:sorteio', 'A formação do time mudou. Sorteie de novo.'],
  // A lista de presença da prévia já não é a do jogo (PT412). Mesmo texto de DRAW_PRESENCE (draw.ts).
  ['PT412:dono:sorteio', 'A lista de presença mudou. Sorteie de novo.'],
  ['PT412:admin:sorteio', 'A lista de presença mudou. Sorteie de novo.'],
  ['22023:dono:sorteio', 'A formação do time mudou. Sorteie de novo.'],
  ['22023:admin:sorteio', 'A formação do time mudou. Sorteie de novo.'],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function teamError(code: string | undefined, who: Who, what: 'time' | 'sorteio'): string {
  return ERRORS.get(`${code}:${who}:${what}`) ?? GENERIC;
}
