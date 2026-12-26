// Regras puras do sorteio (fase 04.1). Sem imports de runtime: carregado direto pelo Node nos testes.
export type DrawMode = 'equilibrado' | 'melhores' | 'aleatorio';
/** `position` = a principal; `extra` = as outras ("também joga"), sem a principal. */
export type DrawPlayer = { id: string; score: number | null; position: string | null; extra?: readonly string[] };
/** Um jogador no sorteio; mesmo formato que save_team_draw lê do jsonb. side 1 = Time A, 2 = Time B, null = nas reservas. */
export type DrawPick = {
  user_id: string;
  side: 1 | 2 | null;
  slot: number | null;
  /** Só nas reservas (side null): de qual time é o banco. Ausente/null = reserva de ninguém (1 time, ou sorteio antigo). */
  bench?: 1 | 2 | null;
};
export type Rng = () => number;
export type DrawSetup = {
  starters: number; // T: titulares do time
  gkKey: string | null; // sigla do goleiro (goalkeeperKey do esporte) ou null
  suggest: Record<number, string | null>; // sugestões do time (vazio com formação própria)
  neutral: number; // nota de quem não tem nota (START = 70)
  /** Jogo clássico: id → lado do time do coração (1 = primeiro time do clássico, 2 = o outro). Quem não está aqui é neutro. */
  fans?: Readonly<Record<string, 1 | 2>>;
};
/** Formação e goleiro com que a prévia foi sorteada. */
export type DrawnWith = {
  formation: string;
  goalkeeper: boolean;
  /** Só quando a prévia saiu da lista de presença de um jogo: o servidor confere se a lista ainda é esta. */
  game?: { id: string; key: string } | null;
};
export type SavedDraw = { mode: DrawMode; formation: string; goalkeeper: boolean; createdAt: string; picks: DrawPick[] };
/** Resultado de salvar; `left` = ids de quem saiu do time entre a prévia e o salvamento. */
export type DrawSaveResult = { ok: boolean; msg: string; left?: string[] };

/**
 * `gk` = tem a sigla do goleiro entre as posições; `pure` = só ela (nunca joga na linha); `keeper` = escolhido para o gol.
 * `pos` = a principal; `extra` = as outras.
 */
type S = { id: string; s: number; gk: boolean; pure: boolean; keeper: boolean; pos: string | null; extra: readonly string[] };

export function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const sum = (xs: S[]) => xs.reduce((t, p) => t + p.s, 0);
const avg = (xs: S[]) => (xs.length ? sum(xs) / xs.length : 0);
const gap = (a: S[], b: S[]) => Math.abs(avg(a) - avg(b));
/** Até 1 ponto de diferença já é equilibrado: parar aqui dá variedade em "Sortear de novo". */
const CLOSE = 1;

/** Uma tentativa: goleiros fixos (um de cada lado), divisão inicial aleatória e trocas de pares enquanto melhora. */
function attempt(ps: S[], rng: Rng): [S[], S[]] {
  const gks = shuffle(ps.filter((p) => p.keeper), rng); // ordem sorteada: qualquer um cai no lado maior
  const fa = gks.length >= 2 ? [gks[0]] : [];
  const fb = gks.length >= 2 ? [gks[1]] : [];
  const rest = shuffle(ps.filter((p) => !fa.includes(p) && !fb.includes(p)), rng);
  const capA = Math.ceil(ps.length / 2);
  const A = [...fa];
  const B = [...fb];
  for (const p of rest) (A.length < capA ? A : B).push(p);
  for (let it = 0; it < 100 && gap(A, B) > CLOSE; it++) {
    let best = gap(A, B);
    let bi = -1;
    let bj = -1;
    for (let i = fa.length; i < A.length; i++)
      for (let j = fb.length; j < B.length; j++) {
        const a2 = A.slice();
        const b2 = B.slice();
        a2[i] = B[j];
        b2[j] = A[i];
        const g = gap(a2, b2);
        if (g < best - 1e-9) {
          best = g;
          bi = i;
          bj = j;
        }
      }
    if (bi < 0) break;
    [A[bi], B[bj]] = [B[bj], A[bi]];
  }
  return [A, B];
}

/**
 * Vagas de um lado: o goleiro escolhido na 1 (sem ele, outro goleiro; sem nenhum, a 1 é de qualquer um), depois quem tem
 * a posição sugerida da vaga como principal, depois como uma das outras, depois por nota.
 */
export function placeSide(side: S[], setup: DrawSetup): Map<string, number> {
  const out = new Map<string, number>();
  const left = [...side].sort((x, y) => y.s - x.s);
  const take = (p: S, slot: number) => {
    out.set(p.id, slot);
    left.splice(left.indexOf(p), 1);
  };
  const free: number[] = Array.from({ length: setup.starters }, (_, i) => i + 1);
  if (setup.gkKey !== null) {
    const gk = left.find((p) => p.keeper) ?? left.find((p) => p.pure) ?? left.find((p) => p.gk);
    if (gk) {
      take(gk, 1);
      free.shift();
    }
  }
  for (const fits of [(q: S, want: string) => q.pos === want, (q: S, want: string) => q.extra.includes(want)]) {
    for (const slot of [...free]) {
      const want = setup.suggest[slot] ?? null;
      const p = want === null ? undefined : left.find((q) => fits(q, want));
      if (p) {
        take(p, slot);
        free.splice(free.indexOf(slot), 1);
      }
    }
  }
  for (const slot of free) if (left[0]) take(left[0], slot);
  return out;
}

/**
 * Sorteia os presentes; `rng` vem de fora (no navegador, o aleatório nativo; nos testes, uma semente).
 * Os modos de 2 times precisam de pelo menos 2 presentes: confira presenceIssue antes.
 */
export function draw(players: readonly DrawPlayer[], mode: DrawMode, setup: DrawSetup, rng: Rng, tries = 40): DrawPick[] {
  const T = setup.starters;
  const gkKey = setup.gkKey;
  const ps: S[] = players.map((p) => {
    const all = [p.position, ...(p.extra ?? [])].filter((k): k is string => k !== null);
    const gk = gkKey !== null && all.includes(gkKey);
    return {
      id: p.id,
      s: p.score ?? setup.neutral,
      gk,
      pure: gk && all.every((k) => k === gkKey),
      keeper: false,
      pos: p.position,
      extra: (p.extra ?? []).filter((k) => k !== p.position),
    };
  });
  // Para o gol, primeiro quem só joga no gol; quem também joga na linha pode ir para lá se o gol já tem dono.
  const byKeeper = (xs: S[]) => [...xs.filter((p) => p.pure), ...xs.filter((p) => p.gk && !p.pure)];
  if (mode === 'melhores') {
    const sorted = shuffle(ps, rng).sort((x, y) => y.s - x.s);
    // O gol é do goleiro: o de nota mais alta entra no time, e as outras vagas saem só por nota. Goleiro que só joga no
    // gol e sobrou fica nas reservas.
    const keeper = byKeeper(sorted)[0];
    if (keeper) keeper.keeper = true;
    const line = sorted.filter((p) => p !== keeper && !p.pure);
    const team = (keeper ? [keeper, ...line] : line).slice(0, T);
    const slots = placeSide(team, setup);
    return ps.map((p) => (slots.has(p.id) ? { user_id: p.id, side: 1, slot: slots.get(p.id)! } : { user_id: p.id, side: null, slot: null }));
  }
  // Dois times: um goleiro de cada lado quando há 2 ou mais. Quem joga (até 2T) é sorteado antes, mantendo os goleiros
  // (UI-SPEC: as reservas não são sempre os piores). Goleiro que só joga no gol e sobrou fica nas reservas.
  // Depois, as reservas ganham um banco (Time A ou B), e a média de cada time conta o banco também.
  let A: S[];
  let B: S[];
  if (setup.fans && Object.keys(setup.fans).length > 0) {
    [A, B] = byFans(ps, mode, setup, rng, tries);
  } else {
    const keepers = byKeeper(shuffle(ps, rng)).slice(0, 2);
    for (const k of keepers) k.keeper = true;
    const others = shuffle(ps.filter((p) => !p.keeper && !p.pure), rng);
    const playing = [...keepers, ...others].slice(0, 2 * T);
    if (mode === 'aleatorio') {
      const fa = keepers.length >= 2 ? [keepers[0]] : [];
      const fb = keepers.length >= 2 ? [keepers[1]] : [];
      const rest = shuffle(playing.filter((p) => !fa.includes(p) && !fb.includes(p)), rng);
      const capA = Math.ceil(playing.length / 2);
      A = [...fa];
      B = [...fb];
      for (const p of rest) (A.length < capA ? A : B).push(p);
    } else {
      const cands = Array.from({ length: tries }, () => attempt(playing, rng));
      const best = Math.min(...cands.map(([a, b]) => gap(a, b)));
      const ok = cands.filter(([a, b]) => gap(a, b) <= Math.max(best + 1e-9, CLOSE));
      [A, B] = ok[Math.floor(rng() * ok.length)];
    }
    if (rng() < 0.5) [A, B] = [B, A];
  }
  const sa = placeSide(A, setup);
  const sb = placeSide(B, setup);
  const benchOf = benchSides(ps.filter((p) => !sa.has(p.id) && !sb.has(p.id)), A, B, setup.fans);
  return ps.map((p) =>
    sa.has(p.id)
      ? { user_id: p.id, side: 1, slot: sa.get(p.id)! }
      : sb.has(p.id)
        ? { user_id: p.id, side: 2, slot: sb.get(p.id)! }
        : { user_id: p.id, side: null, slot: null, bench: benchOf.get(p.id) ?? null },
  );
}

/**
 * Jogo clássico: quem torce para o primeiro time do clássico joga no Time A, quem torce para o outro, no Time B. Os
 * neutros completam e equilibram (até T de cada lado). Um goleiro por lado quando dá: o torcedor primeiro, senão um neutro.
 */
function byFans(ps: S[], mode: DrawMode, setup: DrawSetup, rng: Rng, tries: number): [S[], S[]] {
  const T = setup.starters;
  const fans = setup.fans ?? {};
  const byKeeper = (xs: S[]) => [...xs.filter((p) => p.pure), ...xs.filter((p) => p.gk && !p.pure)];
  const side = (n: 1 | 2) => shuffle(ps.filter((p) => fans[p.id] === n), rng);
  const neutral = shuffle(ps.filter((p) => fans[p.id] === undefined), rng);
  const fa = side(1);
  const fb = side(2);
  const A: S[] = [];
  const B: S[] = [];
  // O goleiro de cada lado: o torcedor (quem só joga no gol primeiro); sem torcedor goleiro, um neutro.
  for (const [team, mine] of [[A, fa], [B, fb]] as const) {
    const k = byKeeper(mine)[0] ?? byKeeper(neutral)[0];
    if (k && setup.gkKey !== null) {
      k.keeper = true;
      team.push(k);
      const pool = mine.includes(k) ? mine : neutral;
      pool.splice(pool.indexOf(k), 1);
    }
  }
  // Goleiro que só joga no gol e sobrou nunca vai para a linha.
  const field = (xs: S[]) => xs.filter((p) => !p.pure);
  for (const p of field(fa)) if (A.length < T) A.push(p);
  for (const p of field(fb)) if (B.length < T) B.push(p);
  const pinnedA = A.length;
  const pinnedB = B.length;
  for (const p of field(neutral)) {
    if (A.length >= T && B.length >= T) break;
    (A.length <= B.length ? (A.length < T ? A : B) : B.length < T ? B : A).push(p);
  }
  if (mode === 'equilibrado') {
    // Só os neutros trocam de lado; torcedores e goleiros ficam onde estão.
    for (let it = 0; it < 100 && gap(A, B) > CLOSE; it++) {
      let best = gap(A, B);
      let bi = -1;
      let bj = -1;
      for (let i = pinnedA; i < A.length; i++)
        for (let j = pinnedB; j < B.length; j++) {
          const a2 = A.slice();
          const b2 = B.slice();
          a2[i] = B[j];
          b2[j] = A[i];
          const g = gap(a2, b2);
          if (g < best - 1e-9) {
            best = g;
            bi = i;
            bj = j;
          }
        }
      if (bi < 0) break;
      [A[bi], B[bj]] = [B[bj], A[bi]];
    }
  }
  void tries;
  return [A, B];
}

/**
 * O banco de cada reserva: torcedor vai para o banco do time dele; os outros, um a um (nota mais alta primeiro), para o
 * time de menor média, contando o banco que já foi montado. Assim a média de cada time inclui as reservas.
 */
function benchSides(rest: S[], A: S[], B: S[], fans?: Readonly<Record<string, 1 | 2>>): Map<string, 1 | 2> {
  const out = new Map<string, 1 | 2>();
  const squad: [S[], S[]] = [[...A], [...B]];
  const order = [...rest].sort((x, y) => y.s - x.s);
  for (const p of order) {
    const fan = fans?.[p.id];
    // Sem time do coração: o plantel menor recebe; com plantéis do mesmo tamanho, o de média mais baixa.
    const smaller = squad[0].length !== squad[1].length ? (squad[0].length < squad[1].length ? 1 : 2) : avg(squad[0]) <= avg(squad[1]) ? 1 : 2;
    const side: 1 | 2 = fan ?? smaller;
    squad[side - 1].push(p);
    out.set(p.id, side);
  }
  return out;
}

/** Resposta de presença, como em lib/game (repetida aqui: um import de runtime entre módulos puros quebra o node --test). */
type Answer = { user_id: string; answer: string; wait: number | null };

/**
 * As posições de cada presente para o sorteio de um jogo (principal primeiro). Goleiro é quem confirmou no gol (só o gol,
 * neste jogo). Quem respondeu "linha", com vaga ou na espera, nunca é goleiro: a sigla do goleiro sai das posições dele.
 * Quem foi marcado à mão sem vaga no gol só conta como goleiro pelas posições cadastradas enquanto faltar goleiro
 * confirmado (no máximo 2). As posições cadastradas não mudam.
 */
export function gamePositions(
  present: readonly { user_id: string; position: string | null; extra?: readonly string[] }[],
  list: readonly Answer[],
  gkKey: string | null,
): Map<string, string[]> {
  const spot = new Map(list.filter((p) => p.wait === 0).map((p) => [p.user_id, p.answer]));
  const said = new Map(list.map((p) => [p.user_id, p.answer]));
  let free = 2 - present.filter((p) => spot.get(p.user_id) === 'goal').length;
  return new Map(
    present.map((p) => {
      const all = [...new Set([p.position, ...(p.extra ?? [])].filter((k): k is string => k !== null))];
      if (gkKey === null) return [p.user_id, all];
      if (spot.get(p.user_id) === 'goal') return [p.user_id, [gkKey]];
      if (!all.includes(gkKey)) return [p.user_id, all];
      const keeps = said.get(p.user_id) !== 'line' && free-- > 0;
      return [p.user_id, keeps ? all : all.filter((k) => k !== gkKey)];
    }),
  );
}

export const DRAW_MODES: readonly { key: DrawMode; name: string; help: (starters: number, goalkeeper?: boolean) => string }[] = [
  { key: 'equilibrado', name: '2 times equilibrados', help: () => 'Divide pelas notas para os dois times ficarem parecidos.' },
  {
    key: 'melhores',
    name: '1 time com os melhores',
    help: (t, goalkeeper) =>
      t === 1
        ? 'O jogador de nota mais alta forma o time; os outros ficam nas reservas.'
        : goalkeeper
          ? `O melhor goleiro e os de nota mais alta formam o time de ${t}; os outros ficam nas reservas.`
          : `Os ${t} de nota mais alta formam o time; os outros ficam nas reservas.`,
  },
  { key: 'aleatorio', name: 'Aleatório', help: () => '2 times na sorte, sem olhar as notas.' },
];

// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const MODES: ReadonlyMap<unknown, DrawMode> = new Map(DRAW_MODES.map((m) => [m.key, m.key]));

export function parseMode(v: unknown): DrawMode | null {
  return MODES.get(v) ?? null;
}

const MAX_PICKS = 100; // mesmo teto de save_team_draw
const MAX_SLOT = 15; // mesmo teto de team_draw_players.slot
// Repetida de lineup.ts: um import de runtime entre módulos puros quebra o node --test.
/** "g:uuid" = convidado (fase 13). */
const UUID = /^(?:g:)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lista do sorteio vinda do navegador, só com as chaves conhecidas, ou null se o formato não serve.
 * Não confere as vagas da formação do time nem quem é do elenco: isso é do banco.
 */
export function parsePicks(v: unknown): DrawPick[] | null {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_PICKS) return null;
  const out: DrawPick[] = [];
  const ids = new Set<string>();
  const places = new Set<string>();
  for (const item of v as unknown[]) {
    if (typeof item !== 'object' || item === null) return null;
    const { user_id, side, slot, bench } = item as Record<string, unknown>;
    if (typeof user_id !== 'string' || !UUID.test(user_id)) return null;
    const id = user_id.toLowerCase(); // para o banco, maiúsculas e minúsculas são o mesmo uuid
    if (ids.has(id)) return null;
    ids.add(id);
    if (side === null && slot === null) {
      // Banco de um dos times só vale para quem está nas reservas.
      out.push(bench === 1 || bench === 2 ? { user_id: id, side, slot, bench } : { user_id: id, side, slot });
      continue;
    }
    if (side !== 1 && side !== 2) return null;
    if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 1 || slot > MAX_SLOT) return null;
    const place = `${side}:${slot}`;
    if (places.has(place)) return null;
    places.add(place);
    out.push({ user_id: id, side, slot });
  }
  return out.some((p) => p.side === 1) ? out : null;
}

/** A formação do time não é mais a da prévia? `drawn` vem do navegador: formato errado também conta como velha. */
export function drawStale(drawn: unknown, formation: string, goalkeeper: boolean): boolean {
  if (typeof drawn !== 'object' || drawn === null) return true;
  const d = drawn as Record<string, unknown>;
  return d.formation !== formation || d.goalkeeper !== goalkeeper;
}

/**
 * Ajuste à mão do sorteio: leva o jogador para `target` (vaga; Time B = vaga + 100, como em lib/sides; null = reservas).
 * Quem estava na vaga vai para o lugar antigo dele. `toBench` (1 = A, 2 = B) escolhe o banco de quem vai para as reservas.
 */
export function movePick(picks: readonly DrawPick[], userId: string, target: number | null, toBench?: 1 | 2): DrawPick[] {
  const me = picks.find((p) => p.user_id === userId);
  if (!me) return [...picks];
  const side: DrawPick['side'] = target === null ? null : target > 100 ? 2 : 1;
  const slot = target === null ? null : target > 100 ? target - 100 : target;
  // Quem vai para as reservas fica no banco do time que deixou (ou no que já era o dele).
  const bench = target === null ? (toBench ?? me.side ?? me.bench ?? null) : null;
  const inherit = (to: DrawPick): DrawPick =>
    to.side === null ? { user_id: to.user_id, side: null, slot: null, ...(me.bench ? { bench: me.bench } : me.side ? { bench: me.side } : {}) } : to;
  return picks.map((p) => {
    if (p === me) return bench ? { user_id: userId, side, slot, bench } : { user_id: userId, side, slot };
    return slot !== null && p.side === side && p.slot === slot ? inherit({ user_id: p.user_id, side: me.side, slot: me.slot }) : p;
  });
}

/** Último sorteio a partir das linhas de team_draws e team_draw_players; null = nenhum salvo. */
export function toSavedDraw(
  row: { mode: string; formation: string; has_goalkeeper: boolean; created_at: string } | null,
  players: { user_id: string; side: number | null; slot: number | null; bench?: number | null }[],
): SavedDraw | null {
  const mode = row && parseMode(row.mode);
  if (!row || !mode) return null;
  return {
    mode,
    formation: row.formation,
    goalkeeper: row.has_goalkeeper,
    createdAt: row.created_at,
    picks: players.map(({ user_id, side, slot, bench }) =>
      (side === 1 || side === 2) && slot !== null
        ? { user_id, side, slot }
        : bench === 1 || bench === 2
          ? { user_id, side: null, slot: null, bench }
          : { user_id, side: null, slot: null },
    ),
  };
}

/** Os dois times na ordem das vagas e as reservas do jogo em ordem de nome. Quem não está mais no elenco some. */
export function splitSides<T extends { user_id: string; name: string }>(
  picks: readonly DrawPick[],
  players: readonly T[],
): { a: (T & { slot: number })[]; b: (T & { slot: number })[]; out: T[]; benchA: T[]; benchB: T[]; free: T[] } {
  const byId = new Map(players.map((p) => [p.user_id, p]));
  const a: (T & { slot: number })[] = [];
  const b: (T & { slot: number })[] = [];
  const out: T[] = [];
  const benchA: T[] = [];
  const benchB: T[] = [];
  for (const { user_id, side, slot, bench } of picks) {
    const player = byId.get(user_id);
    if (!player) continue;
    if (side === null || slot === null) {
      out.push(player);
      if (bench === 1) benchA.push(player);
      else if (bench === 2) benchB.push(player);
    } else (side === 1 ? a : b).push({ ...player, slot });
  }
  a.sort((x, y) => x.slot - y.slot);
  b.sort((x, y) => x.slot - y.slot);
  const byName = (x: T, y: T) => x.name.localeCompare(y.name, 'pt-BR');
  out.sort(byName);
  benchA.sort(byName);
  benchB.sort(byName);
  // `out` = todas as reservas (como antes); `free` = as que não são banco de nenhum time (1 time ou sorteio antigo).
  const free = out.filter((p) => !benchA.includes(p) && !benchB.includes(p));
  return { a, b, out, benchA, benchB, free };
}

/** Média de um lado, sem arredondar; quem não tem nota conta como `neutral`. */
export function sideAverage(scores: readonly (number | null)[], neutral: number): number | null {
  if (scores.length === 0) return null;
  return scores.reduce<number>((t, s) => t + (s ?? neutral), 0) / scores.length;
}

/** Compara as médias já arredondadas, para o texto bater com os números na tela. */
export function balanceText(a: number | null, b: number | null): string | null {
  if (a === null || b === null) return null;
  const d = Math.abs(Math.round(a) - Math.round(b));
  if (d === 0) return 'Mesma média.';
  return `Diferença de média: ${d} ${d === 1 ? 'ponto' : 'pontos'}`;
}

/** Falta ou sobra gente para sortear? Quem fica nas reservas também conta para MAX_PICKS. Com 1 presente, o modo de 2 times poderia deixar o Time A vazio. */
export function presenceIssue(present: number, mode: DrawMode): string | null {
  if (present > MAX_PICKS) return `Marque no máximo ${MAX_PICKS} jogadores para sortear.`;
  if (mode === 'melhores') return present < 1 ? 'Marque pelo menos 1 jogador para sortear.' : null;
  return present < 2 ? 'Marque pelo menos 2 jogadores para sortear 2 times.' : null;
}

// Fuso fixo: o servidor roda em UTC e a hidratação precisa do mesmo texto nos dois lados.
const DATE = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "11/12 às 20:30" */
export function drawDate(iso: string): string {
  const parts = new Map(DATE.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${parts.get('day')}/${parts.get('month')} às ${parts.get('hour')}:${parts.get('minute')}`;
}

export const DRAW_DONE = 'Sorteio feito e salvo. O time já vê no bloco Sorteio.';
export const DRAW_SAVED = 'Sorteio salvo. O time já pode ver.';
export const DRAW_STALE = 'A formação do time mudou. Sorteie de novo.';
export const DRAW_PRESENCE = 'A lista de presença mudou. Sorteie de novo.';
export const DRAW_CLEARED = 'Sorteio apagado.';
export const DRAW_FEW = 'Chame mais gente: o sorteio precisa de pelo menos 2 jogadores no elenco.';

/** Alguém saiu do time entre a prévia e o salvamento. */
export function leftText(name: string): string {
  return `${name} saiu do time. Sorteie de novo.`;
}
