// Retrospectiva do time (fase 17): quando aparece, o período e o que pode entrar na imagem. Sem imports de runtime.
// Nada de último lugar, falta ou dívida (D-06), e número zerado nem é oferecido.

export const MIN_GAMES = 8;

export type Season = { title: string; from: string; to: string };

/**
 * Em dezembro, o ano; no mês de aniversário do time (a partir de 1 ano), os últimos 12 meses. Fora disso, null.
 * `now` = "AAAA-MM-DDTHH:MM" de Brasília (localValue); `created` = teams.created_at.
 */
export function season(now: string, created: string): Season | null {
  const year = Number(now.slice(0, 4));
  const month = Number(now.slice(5, 7));
  if (month === 12) {
    return { title: `${year}`, from: `${year}-01-01T00:00:00-03:00`, to: `${year + 1}-01-01T00:00:00-03:00` };
  }
  const born = new Date(Date.parse(created) - 3 * 3_600_000);
  if (born.getUTCMonth() + 1 !== month) return null;
  const years = year - born.getUTCFullYear();
  if (years < 1) return null;
  const end = `${now}:00-03:00`;
  return { title: years === 1 ? '1 ano de time' : `${years} anos de time`, from: `${year - 1}${now.slice(4)}:00-03:00`, to: end };
}

export type RecapKind = 'eu' | 'time';
export type RecapItem = { key: string; value: string; label: string };
export type MineRow = { games: number; goals: number; assists: number; clean_sheets: number; mvps: number; badges: string[] };
export type TeamRow = { games: number; players: number; matches: number; goals: number; top_name: string | null; top_games: number | null };

const item = (key: string, n: number, one: string, many: string): RecapItem[] =>
  n > 0 ? [{ key, value: String(n), label: n === 1 ? one : many }] : [];

/** `names` = nome de cada conquista (BADGES), para quem chama não precisar de import aqui. */
export function mineItems(r: MineRow, names: Record<string, { name: string }>): RecapItem[] {
  const badges = r.badges.flatMap((b) => (names[b] ? [names[b].name] : []));
  return [
    ...item('jogos', r.games, 'jogo', 'jogos'),
    ...item('gols', r.goals, 'gol', 'gols'),
    ...item('passes', r.assists, 'passe para gol', 'passes para gol'),
    ...item('zeros', r.clean_sheets, 'partida sem levar gol', 'partidas sem levar gol'),
    ...item('mvp', r.mvps, 'vez MVP', 'vezes MVP'),
    ...(badges.length ? [{ key: 'conquistas', value: String(badges.length), label: `${badges.length === 1 ? 'conquista' : 'conquistas'}: ${badges.join(', ')}` }] : []),
  ];
}

export function teamItems(r: TeamRow): RecapItem[] {
  return [
    ...item('jogos', r.games, 'jogo', 'jogos'),
    ...item('gente', r.players, 'pessoa jogou', 'pessoas jogaram'),
    ...item('partidas', r.matches, 'partida', 'partidas'),
    ...item('gols', r.goals, 'gol', 'gols'),
    ...(r.top_name && r.top_games
      ? [{ key: 'presenca', value: String(r.top_games), label: `jogos de ${r.top_name}, quem mais apareceu` }]
      : []),
  ];
}

/** `itens=` do endereço: só chaves que existem, na ordem da lista. Ausente = tudo. */
export function chosen(items: readonly RecapItem[], param: string | null): RecapItem[] {
  if (param === null) return [...items];
  const keys = new Set(param.split(','));
  return items.filter((i) => keys.has(i.key));
}
