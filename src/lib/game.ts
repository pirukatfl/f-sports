// Regras puras do jogo e da presença (fase 04.2). Sem imports de runtime: carregado direto pelo Node nos testes.
// Fase, vagas e fila de verdade vêm do banco (team_game_summary, team_game_list). Aqui só há texto, datas e prévias.
export type Answer = 'line' | 'goal' | 'out';
export type GamePhase = 'open' | 'started' | 'cancelled' | 'past';
/** Linha de team_game_list. wait: 0 = tem vaga, 1.. = colocação na espera, null = não vai. */
export type Presence = { user_id: string; answer: Answer; place: number | null; wait: number | null };
/** Linha de team_game_summary. line_in e goal_in contam só quem tem vaga; goal_spots 0 = esporte sem goleiro. */
export type GameSummary = {
  team_id: string;
  game_id: string;
  starts_at: string;
  place: string;
  reserves: number;
  phase: GamePhase;
  line_spots: number;
  goal_spots: number;
  line_in: number;
  goal_in: number;
  my_answer: Answer | null;
  my_wait: number | null;
};
export type GameWho = 'jogador' | 'dono' | 'admin';
export type GameForm = { day: string; time: string; place: string; reserves: string };
export type GameField = 'dia' | 'hora' | 'local' | 'reservas';
export type GameResult = { ok: true } | { ok: false; msg: string; field?: GameField };
/** `promoted` = ids de quem subiu da espera; `gone` = a pessoa saiu do time (a tela põe o nome com goneText). */
export type PresenceResult = { ok: true; wait: number | null; promoted: string[] } | { ok: false; msg: string; gone?: true };

// ───────── Vagas e fila ─────────

/** Vagas do jogo; mesma conta de game_spots. starters = titulares do time, com o goleiro. */
export function gameSpots(starters: number, goalkeeper: boolean, reserves: number): { line: number; goal: number } {
  const goal = goalkeeper ? 2 : 0;
  return { line: 2 * starters - goal + reserves, goal };
}

/** Quem muda de situação na linha se ela passar a ter `spots` vagas, na ordem da fila. Só para o aviso na tela. */
export function lineShift(list: readonly Presence[], spots: number): { down: string[]; up: string[] } {
  const line = list.filter((p) => p.answer === 'line' && p.place !== null);
  return {
    down: line.filter((p) => p.wait === 0 && p.place! > spots).map((p) => p.user_id),
    up: line.filter((p) => p.wait !== 0 && p.place! <= spots).map((p) => p.user_id),
  };
}

/** Os até 5 locais usados, do mais recente para o mais antigo, sem repetir. */
export function recentPlaces(places: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const p of places) {
    const key = p.toLocaleLowerCase('pt-BR');
    if (!seen.has(key)) seen.set(key, p);
  }
  return [...seen.values()].slice(0, 5);
}

// ───────── Datas ─────────
// Data local = "2027-01-20T20:30", no relógio de São Paulo e sem fuso. O banco recebe e converte assim.

const FMT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2027-01-20T20:30" no relógio de São Paulo: preenche o formulário e diz que dia é hoje. */
export function localValue(at: Date): string {
  const p = new Map(FMT.formatToParts(at).map((x) => [x.type, x.value]));
  return `${p.get('year')}-${p.get('month')}-${p.get('day')}T${p.get('hour')}:${p.get('minute')}`;
}

/** Aceita o starts_at do banco ou uma data local, que o Date leria no fuso do navegador. */
const toLocal = (when: string) => (LOCAL.test(when) ? when : localValue(new Date(when)));
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
const weekday = (day: string) => WEEK[new Date(utc(day)).getUTCDay()];
const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "qui, 17/12" */
export function gameDay(when: string): string {
  const day = toLocal(when).slice(0, 10);
  return `${weekday(day)}, ${dayMonth(day)}`;
}

/** "qui, 17/12 às 20:00", para o meio da frase. */
export function gameDate(when: string): string {
  return `${gameDay(when)} às ${toLocal(when).slice(11)}`;
}

/** Soma dias a "AAAA-MM-DD", sem fuso. */
export function addDays(day: string, n: number): string {
  return new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Próximo dia, a partir de hoje, com o mesmo dia da semana de `last`. */
export function sameWeekday(last: string, today: string): string {
  const gap = (utc(last) - utc(today)) / 86_400_000;
  return addDays(today, ((gap % 7) + 7) % 7);
}

/** Sugestão para o próximo jogo a partir do último. As duas datas são locais. */
export function nextWhen(last: string, now: string): { day: string; time: string } {
  const today = now.slice(0, 10);
  const time = last.slice(11, 16);
  const day = sameWeekday(last.slice(0, 10), today);
  return { day: `${day}T${time}` <= now ? addDays(day, 7) : day, time };
}

/** Opções do campo Dia: os próximos 14 dias. `now` é uma data local. */
export function dayOptions(now: string): { value: string; label: string }[] {
  const today = now.slice(0, 10);
  return Array.from({ length: 14 }, (_, i) => {
    const value = addDays(today, i);
    const near = ['Hoje', 'Amanhã'][i];
    return { value, label: near ? `${near}, ${weekday(value)} ${dayMonth(value)}` : capital(gameDay(`${value}T00:00`)) };
  });
}

/** Opções do campo Hora: de 06:00 a 23:30, de 30 em 30 minutos. */
export function hourGroups(): { label: string; values: string[] }[] {
  const from = (hour: number) =>
    Array.from({ length: 12 }, (_, i) => `${String(hour + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
  return [
    { label: 'Manhã', values: from(6) },
    { label: 'Tarde', values: from(12) },
    { label: 'Noite', values: from(18) },
  ];
}

export type DateIssue = 'dia' | 'hora' | 'passou' | 'longe';
/** Dia e hora do formulário -> data local para o banco, ou o problema. `now` é uma data local. */
export function parseWhen(day: unknown, time: unknown, now: string): { local: string } | { issue: DateIssue } {
  if (typeof day !== 'string' || !/^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(day) || !realDay(day)) return { issue: 'dia' };
  if (typeof time !== 'string' || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time)) return { issue: 'hora' };
  const local = `${day}T${time}`;
  if (local <= now) return { issue: 'passou' }; // mesmo formato: comparar texto é comparar data
  return local > `${addDays(now.slice(0, 10), 365)}${now.slice(10)}` ? { issue: 'longe' } : { local };
}
function realDay(day: string): boolean {
  const t = utc(day);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === day;
}

// ───────── Formulário ─────────

export const MAX_RESERVES = 30;
export const RESERVES_ERROR = 'Reservas vão de 0 a 30.';
const DATE_ERRORS: Record<DateIssue, string> = {
  dia: 'Escolha o dia do jogo.',
  hora: 'Escolha a hora do jogo.',
  passou: 'Escolha um dia e uma hora que ainda não passaram.',
  longe: 'Escolha uma data de até 1 ano.',
};

/** Reservas digitadas: 0..30; undefined = inválido. Só dígitos ASCII. */
export function parseReserves(v: unknown): number | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (!/^[0-9]{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= MAX_RESERVES ? n : undefined;
}

/**
 * Confere o formulário, que vem do navegador com qualquer formato: o que não é texto conta como vazio.
 * `now` e `current` são datas locais; `current` = a do jogo em edição, que vale mesmo depois do começo.
 * Devolve os valores prontos para o banco ou o primeiro campo errado.
 */
export function checkGame(
  form: unknown,
  now: string,
  current: string | null,
): { value: { local: string; place: string; reserves: number } } | { field: GameField; msg: string } {
  const f = (typeof form === 'object' && form !== null ? form : {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const day = text(f.day);
  const time = text(f.time);

  let local = `${day}T${time}`;
  if (local !== current) {
    const when = parseWhen(day, time, now);
    if ('issue' in when) {
      // Um dia que não serve com hora nenhuma é erro do dia, mesmo sem hora escolhida.
      const early = parseWhen(day, '00:00', now);
      const dayFar = 'issue' in early && early.issue === 'longe';
      const dayPast = day < now.slice(0, 10) && day !== current?.slice(0, 10);
      const issue = when.issue === 'dia' ? 'dia' : dayFar ? 'longe' : dayPast ? 'passou' : when.issue;
      const field = issue === 'hora' || (issue === 'passou' && !dayPast) ? 'hora' : 'dia';
      return { field, msg: DATE_ERRORS[issue] };
    }
    local = when.local;
  }

  const place = text(f.place).replace(/[\s\p{Cc}]+/gu, ' ').trim();
  const size = Array.from(place).length; // por code point, como char_length no banco
  if (size === 0) return { field: 'local', msg: 'Diga onde é o jogo.' };
  if (size < 2 || size > 60) return { field: 'local', msg: 'O local vai de 2 a 60 letras.' };

  const reserves = parseReserves(f.reserves);
  if (reserves === undefined) return { field: 'reservas', msg: RESERVES_ERROR };
  return { value: { local, place, reserves } };
}

// ───────── "Quem vai" ─────────

export type GameBlock<T> = {
  key: 'goal' | 'line' | 'goal-wait' | 'line-wait' | 'none' | 'out';
  title: string; // "Linha · 7 de 12"
  label: string; // "Linha, 7 de 12", para leitor de tela
  waiting: boolean; // na espera, o número da linha é `wait`
  people: (T & { wait: number | null })[];
};

/** Blocos de "Quem vai", na ordem da tela. Gol e linha sempre aparecem; os outros, só com gente. */
export function gameBlocks<T extends { user_id: string; name: string }>(
  players: readonly T[],
  list: readonly Presence[],
  summary: Pick<GameSummary, 'line_spots' | 'goal_spots'>,
): GameBlock<T>[] {
  const goalkeeper = summary.goal_spots > 0;
  const byId = new Map(players.map((p) => [p.user_id, p]));
  const going = (goal: boolean, waiting: boolean) =>
    list
      .filter((p) => p.answer !== 'out' && (goalkeeper && p.answer === 'goal') === goal && (p.wait ?? 0) > 0 === waiting)
      .sort((x, y) => (x.place ?? 0) - (y.place ?? 0))
      .flatMap(({ user_id, wait }) => {
        const player = byId.get(user_id); // quem saiu do time entre as duas leituras não aparece
        return player ? [{ ...player, wait }] : [];
      });
  const answers = new Map(list.map((p) => [p.user_id, p.answer]));
  const others = (answer: 'out' | undefined) =>
    players
      .filter((p) => answers.get(p.user_id) === answer)
      .map((p) => ({ ...p, wait: null }))
      .sort((x, y) => x.name.localeCompare(y.name, 'pt-BR'));

  const block = (key: GameBlock<T>['key'], name: string, people: GameBlock<T>['people'], spots?: number): GameBlock<T> => {
    const count = spots === undefined ? `${people.length}` : `${people.length} de ${spots}`;
    return { key, title: `${name} · ${count}`, label: `${name}, ${count}`, waiting: key.endsWith('-wait'), people };
  };
  const always = [block('line', goalkeeper ? 'Linha' : 'Confirmados', going(false, false), summary.line_spots)];
  if (goalkeeper) always.unshift(block('goal', 'Gol', going(true, false), summary.goal_spots));
  return [
    ...always,
    ...[
      block('goal-wait', 'Espera do gol', going(true, true)),
      block('line-wait', goalkeeper ? 'Espera da linha' : 'Lista de espera', going(false, true)),
      block('none', 'Sem resposta', others(undefined)),
      block('out', 'Não vão', others('out')),
    ].filter((b) => b.people.length > 0),
  ];
}

// ───────── Sorteio ─────────

/**
 * Sigla de goleiro para drawPositions e draw() quando o esporte tem goleiro mas nenhuma posição conhecida para ele.
 * Nenhuma posição cadastrada tem este formato, então só a resposta "gol" conta.
 */
export const GOAL_ANSWER = 'resposta:gol';

/**
 * Quem entra no sorteio como goleiro quando há jogo: quem confirmou no gol. Quem confirmou na linha nunca é goleiro.
 * Quem foi marcado à mão só conta pela posição enquanto faltar goleiro confirmado entre os presentes (no máximo 2).
 * Devolve a posição a usar em draw(); a posição cadastrada não muda.
 */
export function drawPositions(
  present: readonly { user_id: string; position: string | null }[],
  list: readonly Presence[],
  gkKey: string | null,
): Map<string, string | null> {
  const spot = new Map(list.filter((p) => p.wait === 0).map((p) => [p.user_id, p.answer]));
  let free = 2 - present.filter((p) => spot.get(p.user_id) === 'goal').length;
  return new Map(
    present.map((p) => {
      const answer = spot.get(p.user_id);
      if (gkKey === null) return [p.user_id, p.position];
      if (answer === 'goal') return [p.user_id, gkKey];
      if (p.position !== gkKey) return [p.user_id, p.position];
      return [p.user_id, answer === undefined && free-- > 0 ? gkKey : null];
    }),
  );
}
