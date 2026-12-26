// Artilharia e Paredão (fase 15). Sem imports de runtime (o Node carrega direto nos testes).
// A conta é do banco (team_scorers); aqui só ordem, posição e textos. Nenhuma lista mostra os últimos.

export type ScorerRow = {
  user_id: string;
  name: string;
  games: number;
  goals: number;
  assists: number;
  keeper_matches: number;
  clean_sheets: number;
};
export type Ranked = ScorerRow & { rank: number };

export const TOP = 5;
/** Paredão só conta quem pegou no gol em 3 partidas ou mais. */
export const MIN_KEEPING = 3;

/** Empate divide a posição; mostra os cinco primeiros e, fora deles, a linha de quem olha. */
function ranked(rows: ScorerRow[], score: (r: ScorerRow) => number[], me: string | null): Ranked[] {
  const compare = (a: ScorerRow, b: ScorerRow) => {
    const x = score(a);
    const y = score(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i] - x[i];
    return 0;
  };
  const sorted = [...rows].sort((a, b) => compare(a, b) || a.name.localeCompare(b.name, 'pt-BR'));
  let rank = 0;
  const all = sorted.map((r, i) => {
    if (i === 0 || compare(sorted[i - 1], r) !== 0) rank = i + 1;
    return { ...r, rank };
  });
  return all.filter((r, i) => i < TOP || r.user_id === me);
}

export const topScorers = (rows: readonly ScorerRow[], me: string | null) =>
  ranked(rows.filter((r) => r.goals > 0 || r.assists > 0), (r) => [r.goals, r.assists], me);

export const topKeepers = (rows: readonly ScorerRow[], me: string | null) =>
  ranked(rows.filter((r) => r.keeper_matches >= MIN_KEEPING && r.clean_sheets > 0), (r) => [r.clean_sheets, r.clean_sheets / r.keeper_matches], me);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const perGame = (r: Pick<ScorerRow, 'goals' | 'games'>) => (r.games ? r.goals / r.games : 0).toFixed(1).replace('.', ',');
export const scorerText = (r: ScorerRow) =>
  `${plural(r.goals, 'gol', 'gols')} · ${plural(r.assists, 'passe', 'passes')} · ${perGame(r)} por jogo`;
export const keeperText = (r: ScorerRow) => `${r.clean_sheets} de ${r.keeper_matches} sem sofrer gol`;
export const mineText = (r: ScorerRow) =>
  [plural(r.goals, 'gol', 'gols'), plural(r.assists, 'passe', 'passes'), plural(r.games, 'jogo', 'jogos'),
    r.keeper_matches > 0 ? `${r.clean_sheets} sem sofrer gol no gol` : null].filter(Boolean).join(' · ');

/** Mês e ano de Brasília, de `now` = "AAAA-MM-DDTHH:MM" (localValue). */
export function periods(now: string) {
  const y = Number(now.slice(0, 4));
  const m = Number(now.slice(5, 7));
  const at = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}-01T00:00:00-03:00`;
  return {
    month: { from: at(y, m), to: m === 12 ? at(y + 1, 1) : at(y, m + 1) },
    year: { from: at(y, 1), to: at(y + 1, 1) },
  };
}
