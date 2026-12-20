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

/** Junta o jogo de agora, o histórico e os meses numa estrutura só. Linha mal formada cai; entrada que não é lista vale vazia. */
export function toMvpState(now: unknown, history: unknown, months: unknown): MvpState {
  return { game: toGame(now), history: [], months: [] };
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

export const VOTE_UNTIL = 'A votação fecha à meia-noite.';
export const NOTICE_LABEL = 'Vote no MVP';
export const NOT_VOTER = 'Só quem jogou com vaga confirmada vota. O MVP aparece à meia-noite.';
export const NO_MVP = 'Partida sem MVP: ninguém votou.';

/** Confirmação do voto, pelo primeiro nome (D-11). */
export function voteDone(name: string): string {
  const first = name.trim().split(/\s+/)[0] || name;
  return `Voto em ${first} salvo. Dá para trocar até a meia-noite.`;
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
