// Noite de pelada (fase 14): regras puras, sem imports de runtime (o Node carrega direto nos testes).
// Quem decide é o banco (night_apply); applyEvents repete a mesma conta no aparelho para o toque aparecer na hora.

export type NightRules = { minutes: number; goals: number; tie: 'both' | 'champion'; max_wins: number; scorers: 'managers' | 'members' };
export const DEFAULT_RULES: NightRules = { minutes: 10, goals: 2, tie: 'both', max_wins: 0, scorers: 'managers' };

export type NightPlayer = { id: string; name: string; keeper: boolean };
export type NightSide = { side: number; name: string; color: string; players: NightPlayer[] };
export type Author = { scorer: string | null; assist: string | null; own_goal: boolean };
/** Autor e passe são ids de jogador ("<uuid>" ou "g:<uuid>"); sem eles, o gol vale do mesmo jeito. */
export type NightGoal = { id: string; side: number; at: string } & Partial<Author>;
export type NightMatch = {
  id: string;
  seq: number;
  side_a: number;
  side_b: number;
  started_at: string;
  paused_at: string | null;
  paused_ms: number;
  ended_at: string | null;
  reason: EndReason | null;
  score_a: number;
  score_b: number;
  winner: number | null;
  goals: NightGoal[];
};
export type NightState = {
  game_id: string;
  now: string;
  starts_at: string;
  closed: boolean;
  ended_at: string | null;
  rules: NightRules;
  operator_id: string | null;
  operator_name: string | null;
  can_score: boolean;
  sides: NightSide[];
  matches: NightMatch[];
};

export type EndReason = 'time' | 'goals' | 'manual';
export type NightEvent = { id: string; at: string } & (
  | { kind: 'start'; match_id: string; side: number; other: number }
  | { kind: 'pause' | 'resume'; match_id: string }
  | { kind: 'goal'; match_id: string; side: number }
  | { kind: 'void'; ref: string }
  | { kind: 'end'; match_id: string; reason: EndReason }
  | { kind: 'swap'; side: number; ref: string }
  | ({ kind: 'author'; ref: string } & Author)
);

/** Coletes: a cor sempre aparece junto do nome, nunca sozinha. */
export const VESTS = [
  { name: 'Preto', color: '#1a1a1a' },
  { name: 'Branco', color: '#ffffff' },
  { name: 'Vermelho', color: '#c62828' },
  { name: 'Azul', color: '#1565c0' },
  { name: 'Verde', color: '#2e7d32' },
  { name: 'Amarelo', color: '#fdd835' },
  { name: 'Laranja', color: '#ef6c00' },
  { name: 'Roxo', color: '#6a1b9a' },
] as const;

const winnerOf = (m: NightMatch) =>
  !m.ended_at || m.score_a === m.score_b ? null : m.score_a > m.score_b ? m.side_a : m.side_b;

/** Aplica os toques ainda não confirmados sobre o último estado do banco. Toque repetido não conta. */
export function applyEvents(state: NightState, events: readonly NightEvent[]): NightState {
  let sides = state.sides;
  const matches = state.matches.map((m) => ({ ...m, goals: [...m.goals] }));
  const voided = new Set(events.flatMap((e) => (e.kind === 'void' ? [e.ref] : [])));
  const authors = new Map<string, Author>(); // vale o último
  for (const e of events) {
    if (e.kind === 'author') {
      authors.set(e.ref, { scorer: e.scorer, assist: e.assist, own_goal: e.own_goal });
      continue;
    }
    if (e.kind === 'swap') {
      const player = sides.flatMap((s) => s.players).find((p) => p.id === e.ref);
      if (player) {
        sides = sides.map((s) => {
          const rest = s.players.filter((p) => p.id !== e.ref);
          return { ...s, players: s.side === e.side ? [...rest, player] : rest };
        });
      }
      continue;
    }
    if (e.kind === 'void') continue;
    const m = matches.find((x) => x.id === e.match_id);
    if (e.kind === 'start') {
      if (m || matches.some((x) => !x.ended_at)) continue;
      matches.push({
        id: e.match_id, seq: matches.length ? matches[matches.length - 1].seq + 1 : 1, side_a: e.side, side_b: e.other,
        started_at: e.at, paused_at: null, paused_ms: 0, ended_at: null, reason: null, score_a: 0, score_b: 0, winner: null, goals: [],
      });
    } else if (!m) {
      continue;
    } else if (e.kind === 'pause') {
      if (!m.paused_at && !m.ended_at) m.paused_at = e.at;
    } else if (e.kind === 'resume') {
      if (m.paused_at) {
        m.paused_ms += Date.parse(e.at) - Date.parse(m.paused_at);
        m.paused_at = null;
      }
    } else if (e.kind === 'goal') {
      if (!m.goals.some((g) => g.id === e.id)) m.goals.push({ id: e.id, side: e.side, at: e.at });
    } else if (e.kind === 'end' && !m.ended_at) {
      if (m.paused_at) {
        m.paused_ms += Date.parse(e.at) - Date.parse(m.paused_at);
        m.paused_at = null;
      }
      m.ended_at = e.at;
      m.reason = e.reason;
    }
  }
  for (const m of matches) {
    m.goals = m.goals.filter((g) => !voided.has(g.id)).map((g) => ({ ...g, ...authors.get(g.id) }));
    m.score_a = m.goals.filter((g) => g.side === m.side_a).length;
    m.score_b = m.goals.filter((g) => g.side === m.side_b).length;
    m.winner = winnerOf(m);
  }
  return { ...state, sides, matches };
}

/** Tempo jogado em ms, pela hora de início e pelas pausas: bloquear o celular não muda nada. */
export function elapsedMs(m: NightMatch, now: number): number {
  const end = m.ended_at ? Date.parse(m.ended_at) : m.paused_at ? Date.parse(m.paused_at) : now;
  return Math.max(0, end - Date.parse(m.started_at) - m.paused_ms);
}

export function clockText(ms: number): string {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Se a partida já acabou pela regra (o app avisa e espera a confirmação). */
export function dueReason(m: NightMatch, rules: NightRules, now: number): EndReason | null {
  if (m.ended_at) return null;
  if (rules.goals > 0 && Math.max(m.score_a, m.score_b) >= rules.goals) return 'goals';
  if (rules.minutes > 0 && elapsedMs(m, now) >= rules.minutes * 60_000) return 'time';
  return null;
}

/**
 * Próximo confronto (sugestão; quem administra confirma ou troca). Vencedor fica, perdedor vai para o fim da fila.
 * Empate: 'both' tira os dois e, se não há dois esperando, sai quem está há mais tempo em quadra; 'champion' mantém
 * quem já vinha em quadra. Com limite de vitórias, o vencedor também sai.
 */
export function nextMatch(
  sides: readonly { side: number }[],
  matches: readonly NightMatch[],
  rules: Pick<NightRules, 'tie' | 'max_wins'>,
): [number, number] | null {
  if (sides.length < 2) return null;
  let queue = sides.map((s) => s.side);
  let court: number[] = [];
  const played = new Map<number, number>(); // partidas seguidas em quadra
  const wins = new Map<number, number>(); // vitórias seguidas
  for (const m of matches) {
    if (!m.ended_at) return [m.side_a, m.side_b];
    const pair = [m.side_a, m.side_b];
    for (const s of queue) if (!pair.includes(s)) { played.delete(s); wins.delete(s); }
    queue = [...queue, ...court].filter((s, i, all) => !pair.includes(s) && all.indexOf(s) === i);
    for (const s of pair) played.set(s, (played.get(s) ?? 0) + 1);
    const longest = [...pair].sort((a, b) => (played.get(b) ?? 0) - (played.get(a) ?? 0));
    let stay: number[] = [];
    let leave: number[] = longest;
    if (m.winner !== null) {
      wins.set(m.winner, (wins.get(m.winner) ?? 0) + 1);
      const out = rules.max_wins > 0 && (wins.get(m.winner) ?? 0) >= rules.max_wins;
      const loser = pair.find((s) => s !== m.winner) as number;
      stay = out && queue.length > 0 ? [] : [m.winner];
      leave = stay.length ? [loser] : [loser, m.winner];
    } else if (rules.tie === 'champion' && (played.get(longest[0]) ?? 0) > (played.get(longest[1]) ?? 0)) {
      stay = [longest[0]];
      leave = [longest[1]];
    } else if (queue.length < 2) {
      stay = queue.length === 0 ? longest : [longest[1]];
      leave = longest.filter((s) => !stay.includes(s));
    }
    queue.push(...leave);
    for (const s of leave) { played.delete(s); wins.delete(s); }
    court = stay;
  }
  const next = [...court, ...queue];
  return next.length < 2 ? null : [next[0], next[1]];
}

export type NightStanding = { side: number; name: string; color: string; played: number; wins: number; draws: number; goals: number };

/** Tabela da noite: mais vitórias, depois empates, depois gols; só partidas encerradas. */
export function standings(state: Pick<NightState, 'sides' | 'matches'>): NightStanding[] {
  const done = state.matches.filter((m) => m.ended_at);
  return state.sides
    .map((s) => {
      const mine = done.filter((m) => m.side_a === s.side || m.side_b === s.side);
      return {
        side: s.side,
        name: s.name,
        color: s.color,
        played: mine.length,
        wins: mine.filter((m) => m.winner === s.side).length,
        draws: mine.filter((m) => m.winner === null).length,
        goals: mine.reduce((t, m) => t + (m.side_a === s.side ? m.score_a : m.score_b), 0),
      };
    })
    .sort((a, b) => b.wins - a.wins || b.draws - a.draws || b.goals - a.goals || a.side - b.side);
}

export const sideName = (sides: readonly NightSide[], n: number) => sides.find((s) => s.side === n)?.name ?? `Time ${n}`;

/** Quem mais fez gol na noite (sem gol contra). Convidado vale aqui; só a artilharia da temporada o deixa de fora. */
export function nightScorers(state: Pick<NightState, 'sides' | 'matches'>): { goals: number; names: string[] } | null {
  const count = new Map<string, number>();
  for (const g of state.matches.flatMap((m) => m.goals)) if (g.scorer && !g.own_goal) count.set(g.scorer, (count.get(g.scorer) ?? 0) + 1);
  const goals = Math.max(0, ...count.values());
  if (goals === 0) return null;
  return { goals, names: [...count].filter(([, n]) => n === goals).map(([id]) => playerName(state.sides, id)).sort((a, b) => a.localeCompare(b, 'pt-BR')) };
}

export const playerName = (sides: readonly NightSide[], id: string) =>
  sides.flatMap((s) => s.players).find((p) => p.id === id)?.name ?? 'sem nome';

export function goalText(sides: readonly NightSide[], g: Partial<Author>): string {
  if (g.own_goal) return g.scorer ? `Gol contra de ${playerName(sides, g.scorer)}` : 'Gol contra';
  if (!g.scorer) return 'Sem autor';
  return g.assist ? `${playerName(sides, g.scorer)}, passe de ${playerName(sides, g.assist)}` : playerName(sides, g.scorer);
}

/** Resumo para o grupo: tabela e placares. Nunca aponta o pior time ou jogador. */
export function nightSummaryText(team: string, day: string, state: NightState): string {
  const done = state.matches.filter((m) => m.ended_at);
  const table = standings(state).filter((s) => s.played > 0);
  return [
    `⚽ ${team} · ${day}`,
    `${done.length} ${done.length === 1 ? 'partida' : 'partidas'}`,
    table.map((s) => `${s.name}: ${s.wins} ${s.wins === 1 ? 'vitória' : 'vitórias'}`).join('\n'),
    done.map((m) => `${sideName(state.sides, m.side_a)} ${m.score_a} × ${m.score_b} ${sideName(state.sides, m.side_b)}`).join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function nightTeamsText(team: string, sides: readonly { name: string; players: readonly { name: string }[] }[]): string {
  return [`Times do ${team}`, ...sides.map((s) => [`*${s.name}*`, ...s.players.map((p) => p.name)].join('\n'))].join('\n\n');
}

export function rulesText(r: NightRules): string {
  const limit = [r.minutes > 0 ? `${r.minutes} min` : null, r.goals > 0 ? `${r.goals} ${r.goals === 1 ? 'gol' : 'gols'}` : null]
    .filter(Boolean)
    .join(' ou ');
  return [
    limit || 'sem tempo nem limite de gols',
    'vencedor fica',
    r.tie === 'both' ? 'empate sai' : 'no empate fica quem já estava',
    r.max_wins > 0 ? `sai com ${r.max_wins} ${r.max_wins === 1 ? 'vitória' : 'vitórias'} seguidas` : null,
  ]
    .filter(Boolean)
    .join(', ');
}

export type BalancePlayer = { id: string; score: number | null; keeper: boolean };

/** Quantos times cabem nos confirmados (no mínimo 2 por time, no máximo 8 times). */
export const maxSides = (confirmed: number) => Math.min(VESTS.length, Math.floor(confirmed / 2));

/** N times com no máximo 1 jogador de diferença: um goleiro por time primeiro, depois quem equilibra a soma das notas. */
export function balanceTeams<T extends BalancePlayer>(players: readonly T[], n: number, rng: () => number, neutral = 70): T[][] {
  const mixed = [...players];
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  const teams: T[][] = Array.from({ length: n }, () => []);
  const score = (p: T) => p.score ?? neutral;
  const total = (t: T[]) => t.reduce((s, p) => s + score(p), 0);
  const keepers = mixed.filter((p) => p.keeper).slice(0, n);
  keepers.forEach((p, i) => teams[i].push(p));
  for (const p of mixed.filter((x) => !keepers.includes(x)).sort((a, b) => score(b) - score(a))) {
    const least = Math.min(...teams.map((t) => t.length));
    teams.filter((t) => t.length === least).sort((a, b) => total(a) - total(b))[0].push(p);
  }
  return teams;
}

/**
 * Primeiros times por ordem de chegada (fase 16): os `size` primeiros formam o time 1, os seguintes o 2. Quem não tem
 * chegada marcada vem depois; quem sobrar entra um por time.
 */
export function arrivalTeams<T extends { id: string }>(players: readonly T[], arrived: readonly string[], n: number, size: number): T[][] {
  const at = new Map(arrived.map((id, i) => [id, i]));
  const order = [...players].sort((a, b) => (at.get(a.id) ?? arrived.length) - (at.get(b.id) ?? arrived.length));
  const per = Math.max(1, Math.min(size, Math.floor(order.length / n)));
  const teams = Array.from({ length: n }, (_, i) => order.slice(i * per, (i + 1) * per));
  order.slice(n * per).forEach((p, i) => teams[i % n].push(p));
  return teams;
}

const ERRORS: Record<string, string> = {
  '42501': 'Você não pode fazer isso nesta noite.',
  '22023': 'Dados inválidos. Recarregue a página.',
  PT409: 'A noite já começou: não dá para montar os times de novo.',
  PT410: 'Esta noite já passou do prazo (48 horas depois do jogo) ou o jogo foi cancelado.',
  PT412: 'A lista de presença mudou. Sorteie de novo.',
  P0002: 'A noite não foi montada. Recarregue a página.',
  PGRST202: 'A noite de pelada ainda não está liberada no banco.',
};
export const nightError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(ERRORS, code) ? ERRORS[code] : 'Não foi possível salvar. Tente de novo.';

export const REJECTED: Record<string, string> = {
  operator: 'outra pessoa assumiu o placar',
  time: 'a hora do aparelho está fora do jogo',
  ended: 'a noite já foi encerrada',
  open_match: 'já havia uma partida aberta',
  player: 'o jogador não tem vaga neste jogo',
  invalid: 'toque inválido',
};
