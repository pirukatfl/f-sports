// Regras e textos puros do MVP da partida (fase 7). Sem imports de runtime: carregado direto pelo Node nos testes.
// Votos, janela, apuração e permissão são do banco (team_mvp e companhia, 20261223). Aqui só há tipos, leitura segura
// das linhas, textos e escolhas de tela. Nenhum texto do banco chega à tela.

export type MvpPerson = { user_id: string; name: string; avatar_url: string | null; votes: number };
/** Jogo do cartão de voto. Só contagens e o voto de quem olha: nada diz quem votou em quem. */
export type MvpGame = {
  gameId: string;
  day: string;
  phase: 'open' | 'closed';
  settled: boolean;
  eligible: number;
  voters: number;
  canVote: boolean;
  myVote: string | null;
  candidates: MvpPerson[];
  mvps: MvpPerson[];
};
export type MvpMatch = { gameId: string; day: string; mvps: MvpPerson[] };
export type MvpMonth = { month: string; mvps: (MvpPerson & { crowns: number })[] };
export type MvpState = { game: MvpGame | null; history: MvpMatch[]; months: MvpMonth[] };
export type MvpResult = { ok: true } | { ok: false; msg: string };
export type PlayerMvps = {
  matches: { teamId: string; teamName: string; gameId: string; day: string }[];
  months: { teamId: string; teamName: string; month: string }[];
};
export type AdminMvpGame = {
  gameId: string;
  day: string;
  phase: 'open' | 'closed';
  votes: { voterId: string; voterName: string; votedId: string; votedName: string; counted: boolean }[];
  mvps: MvpPerson[];
};
export type AdminMvp = { games: AdminMvpGame[]; months: MvpMonth[] };
export type ConfettiPiece = { x: number; y: number; dx: number; spin: number; color: 'home' | 'away' | 'accent' | 'crown'; rest: boolean };

type Row = Record<string, unknown>;

// ───────── Leitura segura das linhas ─────────

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const list = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRow) : []);

function person(v: Row): MvpPerson | null {
  const id = str(v.user_id);
  const name = str(v.name);
  if (!id || !name) return null;
  return { user_id: id, name, avatar_url: str(v.avatar_url), votes: count(v.votes) };
}

const people = (v: unknown): MvpPerson[] => list(v).flatMap((r) => person(r) ?? []);

function toGame(rows: unknown): MvpGame | null {
  const r = list(rows)[0];
  if (!r) return null;
  const gameId = str(r.game_id);
  const day = str(r.game_day);
  const phase = r.phase;
  if (!gameId || !day || (phase !== 'open' && phase !== 'closed')) return null;
  return {
    gameId,
    day,
    phase,
    settled: r.settled === true,
    eligible: count(r.eligible),
    voters: count(r.voters),
    canVote: r.can_vote === true,
    myVote: str(r.my_vote),
    candidates: people(r.candidates).map((p) => ({ ...p, votes: 0 })),
    mvps: people(r.mvps),
  };
}

const DAY = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;
const day = (v: unknown): string | null => (typeof v === 'string' && DAY.test(v) ? v : null);

/** Agrupa linhas por chave, na ordem em que cada chave aparece (empate = várias linhas do mesmo jogo ou mês). */
function group<T>(rows: Row[], key: (r: Row) => string | null, add: (r: Row) => T | null): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const item = add(r);
    if (k === null || item === null) continue;
    out.set(k, [...(out.get(k) ?? []), item]);
  }
  return out;
}

function toHistory(rows: unknown): MvpMatch[] {
  const byGame = group(list(rows), (r) => (day(r.game_day) && str(r.game_id)) || null, person);
  const days = new Map(list(rows).flatMap((r) => (str(r.game_id) && day(r.game_day) ? [[str(r.game_id)!, day(r.game_day)!] as const] : [])));
  return [...byGame].map(([gameId, mvps]) => ({ gameId, day: days.get(gameId)!, mvps }));
}

function toMonths(rows: unknown): MvpMonth[] {
  const byMonth = group(
    list(rows),
    (r) => day(r.month),
    (r) => {
      const p = person(r);
      return p && { ...p, crowns: count(r.crowns) };
    },
  );
  return [...byMonth].map(([month, mvps]) => ({ month, mvps }));
}

/** Junta o jogo de agora, o histórico e os meses numa estrutura só. Linha mal formada cai; entrada que não é lista vale vazia. */
export function toMvpState(now: unknown, history: unknown, months: unknown): MvpState {
  return { game: toGame(now), history: toHistory(history), months: toMonths(months) };
}

// ───────── Cartão de voto ─────────

/** O aviso "Vote no MVP": votação aberta, a pessoa pode votar e ainda não votou (D-12). */
export function showNotice(state: MvpState | null): boolean {
  const g = state?.game;
  return !!g && g.phase === 'open' && g.canVote && g.myVote === null;
}

/** "5 de 10 votaram" (D-08). Sem ninguém com vaga, nada a dizer. */
export function votersText(voters: number, eligible: number): string {
  if (eligible <= 0) return '';
  return `${voters} de ${eligible} ${voters === 1 ? 'votou' : 'votaram'}`;
}

export const VOTE_UNTIL = 'A votação fecha 24 horas depois do jogo.';
export const NOTICE_LABEL = 'Vote no MVP';
export const NOT_VOTER = 'Só quem jogou com vaga confirmada vota. O MVP aparece quando a votação fecha.';
export const NO_MVP = 'Partida sem MVP: ninguém votou.';

/** Confirmação do voto, pelo primeiro nome (D-11). */
export function voteDone(name: string): string {
  const first = name.trim().split(/\s+/)[0] || name;
  return `Voto em ${first} salvo. Dá para trocar até a votação fechar.`;
}

// ───────── Erros ─────────

const GENERIC = 'Não foi possível salvar o voto. Verifique a conexão e tente de novo.';
const OFF = 'A votação do MVP ainda não está disponível.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['PT410', 'A votação já fechou.'],
  ['PT423', 'A votação abre na hora do jogo.'],
  ['42501', 'Só quem jogou com vaga confirmada vota no MVP.'],
  ['22023', 'Escolha alguém que jogou com você.'],
  ['PGRST202', OFF], // banco sem a migration 20261223
  ['42883', OFF],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function mvpError(code: string | undefined): string {
  return ERRORS.get(String(code)) ?? GENERIC;
}

// ───────── Telas: coroa, títulos, dias e meses ─────────

/** Quem leva a coroa: só os MVPs de jogo fechado e apurado, nunca com a votação aberta (D-14). */
export function crownedIds(state: MvpState | null): string[] {
  const g = state?.game;
  return g && g.phase === 'closed' && g.settled ? g.mvps.map((p) => p.user_id) : [];
}

/** Um MVP ou o empate (D-07). */
export function mvpHeading(n: number): string {
  return n > 1 ? 'MVPs da partida · empate' : 'MVP da partida';
}

export const votesText = (n: number): string => `${n} ${n === 1 ? 'voto' : 'votos'}`;
export const crownsText = (n: number): string => `${n} ${n === 1 ? 'coroa' : 'coroas'}`;

const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "qui, 17/12". O dia da semana sai da conta de dias desde 1970 (uma quinta), sem Date e sem fuso. */
export function dayLabel(d: string): string {
  const [y, m, dd] = d.split('-').map(Number);
  const week = (((Math.floor(Date.UTC(y, m - 1, dd) / 86_400_000) + 4) % 7) + 7) % 7;
  return `${WEEK[week]}, ${d.slice(8, 10)}/${d.slice(5, 7)}`;
}

/** "novembro de 2026", do texto "AAAA-MM-01" (um Date em Brasília cairia em 31/10). */
export function monthLabel(month: string): string {
  return `${MONTHS[Number(month.slice(5, 7)) - 1] ?? ''} de ${month.slice(0, 4)}`;
}

/**
 * O mês no alto (D-16): durante o mês de Brasília seguinte, os vencedores do mês que acabou. `now` é o texto de
 * localValue de agora (game.ts), "AAAA-MM-DDTHH:MM".
 */
export function monthOnTop(months: MvpMonth[], now: string): MvpMonth[] {
  const y = Number(now.slice(0, 4));
  const m = Number(now.slice(5, 7));
  if (!Number.isFinite(y) || !(m >= 1 && m <= 12)) return [];
  const key = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
  return months.filter((x) => x.month === key);
}

// ───────── Perfil ─────────

/** Do mais novo ao mais antigo; a ordem recebida decide o empate de dia. */
const newestFirst = <T>(items: T[], at: (t: T) => string): T[] => [...items].sort((a, b) => at(b).localeCompare(at(a)));

export function toPlayerMvps(rows: unknown): PlayerMvps {
  const matches: PlayerMvps['matches'] = [];
  const months: PlayerMvps['months'] = [];
  for (const r of list(rows)) {
    const teamId = str(r.team_id);
    const teamName = str(r.team_name);
    const d = day(r.day);
    if (!teamId || !teamName || !d) continue;
    if (r.kind === 'partida') {
      const gameId = str(r.game_id);
      if (gameId) matches.push({ teamId, teamName, gameId, day: d });
    } else if (r.kind === 'mes') {
      months.push({ teamId, teamName, month: d });
    }
  }
  return { matches: newestFirst(matches, (m) => m.day), months: newestFirst(months, (m) => m.month) };
}

/** "3× MVP" ou "1× MVP do mês". */
export function countLabel(n: number, kind: 'partida' | 'mes'): string {
  return `${n}× MVP${kind === 'mes' ? ' do mês' : ''}`;
}

/** As entradas mais novas do perfil, partidas e meses juntos (o mês pesa a data do dia 1). */
export type MvpEntry = { kind: 'partida' | 'mes'; teamId: string; teamName: string; when: string };
export function recentMvps(p: PlayerMvps, limit = 10): MvpEntry[] {
  const all: MvpEntry[] = [
    ...p.matches.map((m) => ({ kind: 'partida' as const, teamId: m.teamId, teamName: m.teamName, when: m.day })),
    ...p.months.map((m) => ({ kind: 'mes' as const, teamId: m.teamId, teamName: m.teamName, when: m.month })),
  ];
  return newestFirst(all, (e) => e.when).slice(0, limit);
}

/** "3× MVP · 1× MVP do mês"; quem nunca foi MVP recebe "". */
export function mvpCounts(matches: number, months: number): string {
  return [matches > 0 && countLabel(matches, 'partida'), months > 0 && countLabel(months, 'mes')].filter(Boolean).join(' · ');
}

// ───────── Admin ─────────

/** Votos por jogo (só o admin os recebe), com os MVPs que o histórico apurou para aquele jogo. */
export function toAdminMvp(votes: unknown, history: unknown, months: unknown): AdminMvp {
  const mvps = new Map(toHistory(history).map((h) => [h.gameId, h.mvps]));
  const games = new Map<string, AdminMvpGame>();
  for (const r of list(votes)) {
    const gameId = str(r.game_id);
    const d = day(r.game_day);
    const voterId = str(r.voter_id);
    const voterName = str(r.voter_name);
    const votedId = str(r.voted_id);
    const votedName = str(r.voted_name);
    const phase = r.phase;
    if (!gameId || !d || !voterId || !voterName || !votedId || !votedName || (phase !== 'open' && phase !== 'closed')) continue;
    const game = games.get(gameId) ?? { gameId, day: d, phase, votes: [], mvps: mvps.get(gameId) ?? [] };
    game.votes.push({ voterId, voterName, votedId, votedName, counted: r.counted === true });
    games.set(gameId, game);
  }
  return { games: [...games.values()], months: toMonths(months) };
}

// ───────── Confete (D-18) ─────────

const P = (x: number, y: number, dx: number, spin: number, color: ConfettiPiece['color'], rest = false): ConfettiPiece => ({
  x,
  y,
  dx,
  spin,
  color,
  rest,
});

/**
 * Tabela fixa: servidor e navegador desenham o mesmo, sem número aleatório. Peças que caem (x ao longo do cartão, y de
 * onde partem, dx em px de deriva, spin em graus) e peças que ficam em volta da foto (rest).
 */
export const CONFETTI: readonly ConfettiPiece[] = [
  P(6, 2, 10, 220, 'home'),
  P(14, 0, -8, -180, 'crown'),
  P(22, 4, 14, 300, 'accent'),
  P(30, 1, -12, -260, 'away'),
  P(38, 3, 8, 200, 'crown'),
  P(46, 0, -10, -320, 'home'),
  P(54, 2, 12, 240, 'accent'),
  P(62, 4, -14, -200, 'away'),
  P(70, 1, 10, 280, 'home'),
  P(78, 3, -8, -240, 'crown'),
  P(86, 0, 12, 180, 'accent'),
  P(94, 2, -10, -300, 'away'),
  P(18, 6, -6, 160, 'home'),
  P(50, 5, 6, -220, 'crown'),
  P(66, 7, -12, 260, 'accent'),
  P(90, 6, 8, -180, 'away'),
  P(24, 40, 0, 20, 'home', true),
  P(36, 28, 0, -35, 'crown', true),
  P(16, 56, 0, 50, 'accent', true),
  P(76, 36, 0, -25, 'away', true),
  P(64, 24, 0, 40, 'crown', true),
  P(84, 54, 0, -55, 'home', true),
  P(30, 66, 0, 30, 'away', true),
  P(70, 64, 0, -45, 'accent', true),
];
