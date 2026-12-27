// Regras puras do jogo e da presença (fase 04.2). Sem imports de runtime: carregado direto pelo Node nos testes.
// Fase, vagas e fila de verdade vêm do banco (team_game_summary, team_game_list). Aqui só há texto, datas e prévias.
export type Answer = 'line' | 'goal' | 'out';
export type GamePhase = 'open' | 'started' | 'cancelled' | 'past';
/** Linha de team_game_list. wait: 0 = tem vaga, 1.. = colocação na espera, null = não vai. */
export type Presence = {
  user_id: string;
  answer: Answer;
  place: number | null;
  wait: number | null;
  /** Espera só por causa da prioridade do mensalista (fase 16): não entra antes do prazo, mesmo sobrando vaga. */
  held?: boolean;
};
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
  /** Toda semana. Falta no banco sem a migration 20261220: conta como não. */
  weekly?: boolean;
  /** Pin do local no mapa (20270107). Falta ou vem nulo quando ninguém pôs. */
  lat?: number | null;
  lng?: number | null;
  /** Regras da pelada (fase 16), só no jogo aberto: fim da prioridade (se ainda não passou) e prazo para desistir. */
  held_until?: string | null;
  late_from?: string | null;
  late?: boolean;
};
export type GameWho = 'jogador' | 'dono' | 'admin';
export type Pin = { lat: number; lng: number };
export type GameForm = { day: string; time: string; place: string; reserves: string; weekly?: boolean; pin?: Pin | null };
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
    up: line.filter((p) => p.wait !== 0 && !p.held && p.place! <= spots).map((p) => p.user_id),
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
export const toLocal = (when: string) => (LOCAL.test(when) ? when : localValue(new Date(when)));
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

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** 0 = domingo. `day` é "AAAA-MM-DD". */
export const weekdayOf = (day: string) => new Date(utc(day)).getUTCDay();

/** Próxima data no dia da semana escolhido; hoje só se a hora ainda não passou. `now` é uma data local. */
export function nextOnWeekday(week: number, time: string, now: string): string {
  const day = sameWeekday(addDays('2026-01-04', week), now.slice(0, 10)); // 04/01/2026 é um domingo
  return time && `${day}T${time}` <= now ? addDays(day, 7) : day;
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

/** Pin válido (dentro da faixa do globo) ou null: um pin quebrado nunca impede de salvar o jogo. */
export function parsePin(v: unknown): Pin | null {
  if (typeof v !== 'object' || v === null) return null;
  const { lat, lng } = v as Record<string, unknown>;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** Link do Maps: abre no pin quando há, senão busca o texto do local. */
export function mapsUrl(game: { place: string; lat?: number | null; lng?: number | null }): string {
  const pin = parsePin({ lat: game.lat, lng: game.lng });
  const query = pin ? `${pin.lat},${pin.lng}` : game.place;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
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
): { value: { local: string; place: string; reserves: number; weekly: boolean; pin: Pin | null } } | { field: GameField; msg: string } {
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
  return { value: { local, place, reserves, weekly: f.weekly === true, pin: parsePin(f.pin) } };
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
 * Quem entra no sorteio como goleiro quando há jogo: quem confirmou no gol. Quem respondeu "linha", com vaga ou na
 * espera, nunca é goleiro. Quem foi marcado à mão sem ter vaga no gol (sem resposta, "não vai" ou na espera do gol) só
 * conta pela posição cadastrada, enquanto faltar goleiro confirmado entre os presentes (no máximo 2).
 * Devolve a posição a usar em draw(); a posição cadastrada não muda.
 */
export function drawPositions(
  present: readonly { user_id: string; position: string | null }[],
  list: readonly Presence[],
  gkKey: string | null,
): Map<string, string | null> {
  // `spot` = quem tem vaga; `said` = o que cada um respondeu, na vaga ou na espera.
  const spot = new Map(list.filter((p) => p.wait === 0).map((p) => [p.user_id, p.answer]));
  const said = new Map(list.map((p) => [p.user_id, p.answer]));
  let free = 2 - present.filter((p) => spot.get(p.user_id) === 'goal').length;
  return new Map(
    present.map((p) => {
      const answer = spot.get(p.user_id);
      if (gkKey === null) return [p.user_id, p.position];
      if (answer === 'goal') return [p.user_id, gkKey];
      if (p.position !== gkKey) return [p.user_id, p.position];
      return [p.user_id, said.get(p.user_id) !== 'line' && free-- > 0 ? gkKey : null];
    }),
  );
}

/**
 * O que alimenta o sorteio de um jogo: quem está confirmado (com vaga) e quem está confirmado no gol. Quem está na espera,
 * quem não vai e quem não respondeu não entram: só mudar uma destas coisas muda o sorteio. Mesma chave no navegador e no
 * servidor, as duas a partir de team_game_list.
 */
export function presenceKey(list: readonly Presence[]): string {
  return list
    .filter((p) => p.wait === 0 && p.answer !== 'out')
    .map((p) => `${p.user_id}:${p.answer === 'goal' ? 'g' : 'l'}`)
    .sort()
    .join(',');
}

/** De qual jogo e de qual lista de confirmados saiu uma prévia. Prévia sem jogo não tem `from`. */
export type DrawFrom = { id: string; key: string };

// Sem import: game.ts é puro e os testes o carregam sozinho (como draw.ts, que tem o mesmo padrão).
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FROM_ID = new RegExp(`^${UUID}$`, 'i');
// '' ou "uuid:g" / "uuid:l" separados por vírgula: o formato de presenceKey, que o banco compara com o jogo travado.
// Convidado entra na chave como "g:uuid" (fase 13).
const FROM_KEY = new RegExp(`^(?:(?:g:)?${UUID}:[gl](?:,(?:g:)?${UUID}:[gl])*)?$`);
const FROM_MAX = 100;

/**
 * A prévia do sorteio, vinda do navegador, no formato que save_team_draw aceita. `null` (ou `undefined`) = sorteio feito
 * sem jogo; `undefined` = formato errado. Quem decide se a lista ainda vale é o banco; aqui só o formato.
 */
export function drawFrom(from: unknown): DrawFrom | null | undefined {
  if (from === undefined || from === null) return null;
  if (typeof from !== 'object' || Array.isArray(from)) return undefined;
  const { id, key } = from as Record<string, unknown>;
  if (typeof id !== 'string' || typeof key !== 'string') return undefined;
  if (!FROM_ID.test(id) || !FROM_KEY.test(key)) return undefined;
  if (key !== '' && key.split(',').length > FROM_MAX) return undefined;
  return { id, key };
}

/**
 * A prévia saiu da lista de presença de um jogo e esta lista já não é a de agora? `from` vem do navegador: formato
 * errado também conta como velho. Sem `from` (prévia feita sem jogo) nada é comparado. `now` = o jogo aberto ou
 * começado de agora; com outro jogo, ou sem jogo, a lista da prévia deixou de existir.
 */
export function presenceStale(from: unknown, now: { id: string; list: readonly Presence[] } | null): boolean {
  if (from === undefined || from === null) return false;
  if (typeof from !== 'object') return true;
  const f = from as Record<string, unknown>;
  if (typeof f.id !== 'string' || typeof f.key !== 'string') return true;
  return now === null || now.id !== f.id || presenceKey(now.list) !== f.key;
}

// ───────── Textos ─────────
// As frases do Copywriting Contract que dependem de dados. Os nomes chegam completos; a tela mostra o primeiro nome.

type Names = ReadonlyMap<string, string>; // user_id -> nome, do elenco já carregado
type Counts = Pick<GameSummary, 'line_spots' | 'goal_spots' | 'line_in' | 'goal_in'> &
  Partial<Pick<GameSummary, 'held_until' | 'late_from' | 'late'>>;
type Mark = Pick<Presence, 'answer' | 'wait'>;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const reserveCount = (n: number) => count(n, 'reserva', 'reservas');
// Repetida de lineup.ts: um import de runtime entre módulos puros quebra o node --test.
const first = (name: string) => name.trim().split(/\s+/)[0] || name;
/** Primeiros nomes, sem quem não está no elenco carregado. */
const firsts = (ids: readonly string[], names: Names) =>
  ids.flatMap((id) => {
    const name = names.get(id);
    return name === undefined ? [] : [first(name)];
  });

const hasGoal = (game: Pick<GameSummary, 'goal_spots'>) => game.goal_spots > 0;
const free = (game: Counts, list: 'line' | 'goal') =>
  list === 'goal' ? game.goal_spots - game.goal_in : game.line_spots - game.line_in;

/** "presença confirmada na linha" ou "em 2º na lista de espera da linha"; sem goleiro, sem dizer a lista. */
function standing(answer: 'line' | 'goal', wait: number | null, goalkeeper: boolean): string {
  const goal = answer === 'goal';
  if (wait) return `em ${wait}º na lista de espera${goalkeeper ? (goal ? ' do gol' : ' da linha') : ''}`;
  return `presença confirmada${goalkeeper ? (goal ? ' no gol' : ' na linha') : ''}`;
}

/** "Hoje, 13/12 às 20:00", "Amanhã, 14/12 às 20:00" ou "Qui, 17/12 às 20:00". `now` é uma data local. */
export function gameTitle(when: string, now: string): string {
  const local = toLocal(when);
  const day = local.slice(0, 10);
  const today = now.slice(0, 10);
  const near = day === today ? 'Hoje' : day === addDays(today, 1) ? 'Amanhã' : null;
  return near ? `${near}, ${dayMonth(day)} às ${local.slice(11)}` : capital(gameDate(local));
}

/** "14 vagas: 2 no gol + 12 na linha (8 titulares + 4 reservas)" */
export function placesTotal(starters: number, goalkeeper: boolean, reserves: number): string {
  const { line, goal } = gameSpots(starters, goalkeeper, reserves);
  const total = `${line + goal} vagas:`;
  const playing = `${line - reserves} titulares`;
  if (!goalkeeper) return `${total} ${playing}${reserves === 0 ? ', sem reservas' : ` + ${reserveCount(reserves)}`}`;
  const rest = reserves === 0 ? ', sem reservas' : ` (${playing} + ${reserveCount(reserves)})`;
  return `${total} ${goal} no gol + ${line} na linha${rest}`;
}

/** Opções do campo Reservas, já com o total: "4 reservas · 14 vagas". */
export function reserveOptions(starters: number, goalkeeper: boolean): { value: string; label: string }[] {
  return Array.from({ length: MAX_RESERVES + 1 }, (_, n) => {
    const { line, goal } = gameSpots(starters, goalkeeper, n);
    return { value: String(n), label: `${n === 0 ? 'Sem reservas' : reserveCount(n)} · ${line + goal} vagas` };
  });
}

export function reservesNote(formation: string): string {
  return `Reservas valem para o jogo inteiro. Titulares seguem a formação do time, ${formation}.`;
}

/** "9 de 14 confirmados" */
/** "Faltam 9 para fechar" / "Times fechados"; só confirmados com vaga contam. */
export function fillText(game: Counts): string {
  const left = game.line_spots + game.goal_spots - game.line_in - game.goal_in;
  return left <= 0 ? 'Times fechados' : left === 1 ? 'Falta 1 para fechar' : `Faltam ${left} para fechar`;
}

/** 0..1 do quanto a lista já encheu. */
export function fillRatio(game: Counts): number {
  const total = game.line_spots + game.goal_spots;
  return total <= 0 ? 0 : Math.min(1, (game.line_in + game.goal_in) / total);
}

export function confirmedText(game: Counts): string {
  return `${game.line_in + game.goal_in} de ${game.line_spots + game.goal_spots} confirmados`;
}

/**
 * Segunda linha do botão de presença. `person` = de quem é a resposta (null = sem resposta). Com a lista cheia, quem já
 * tem a vaga lê a própria situação: "Lista de espera" no botão marcado pareceria dizer que a pessoa está na espera.
 */
export function buttonNote(game: Counts, list: 'line' | 'goal', person: Mark | null): string {
  if (person?.answer === list && person.wait) return `Em ${person.wait}º na espera`;
  const n = free(game, list);
  if (n > 0) return count(n, 'vaga livre', 'vagas livres');
  return person?.answer === list ? 'Vaga confirmada' : 'Lista de espera';
}

/** Tag de vagas cheias, ou null enquanto houver vaga nas duas listas. */
export function fullTag(game: Counts): string | null {
  const line = free(game, 'line') <= 0;
  if (!hasGoal(game)) return line ? 'Vagas cheias' : null;
  const goal = free(game, 'goal') <= 0;
  return line && goal ? 'Vagas cheias' : line ? 'Linha cheia' : goal ? 'Gol cheio' : null;
}

/** Aviso para quem ainda não respondeu, ou null enquanto houver vaga nas duas listas. */
export function fullNotice(game: Counts): string | null {
  const line = free(game, 'line') <= 0;
  const goal = hasGoal(game) && free(game, 'goal') <= 0;
  if (!line && !goal) return null;
  const which = !hasGoal(game) ? '' : line && goal ? ' da linha e do gol' : line ? ' da linha' : ' do gol';
  return `As vagas${which} encheram: quem confirmar agora entra na lista de espera.`;
}

/** Situação de quem está olhando. */
export function mySituation(game: Pick<GameSummary, 'phase' | 'goal_spots' | 'my_answer' | 'my_wait'>): string {
  const { my_answer: answer, my_wait: wait } = game;
  if (answer === null) return game.phase === 'open' ? 'Você vai?' : 'Você não respondeu.';
  if (answer === 'out') return 'Você avisou que não vai.';
  const text = standing(answer, wait, hasGoal(game));
  return wait ? `Você está ${text}.` : `${capital(text)}.`;
}

/** Botões de presença do painel de quem administra. "Tirar resposta" só para quem respondeu. */
export function presenceMarks(game: GameSummary, person: Mark | null): { next: Answer | null; label: string; note?: string }[] {
  const goalkeeper = game.goal_spots > 0;
  return [
    { next: 'line', label: goalkeeper ? 'Vai na linha' : 'Vai', note: buttonNote(game, 'line', person) },
    ...(goalkeeper ? [{ next: 'goal' as const, label: 'Vai no gol', note: buttonNote(game, 'goal', person) }] : []),
    { next: 'out', label: 'Não vai' },
    ...(person ? [{ next: null, label: 'Tirar resposta' }] : []),
  ];
}

/** Situação de outro jogador, no painel do dono; null = sem resposta. */
export function theirSituation(person: Mark | null, goalkeeper: boolean): string {
  if (person === null) return 'Sem resposta.';
  if (person.answer === 'out') return 'Avisou que não vai.';
  return `${capital(standing(person.answer, person.wait, goalkeeper))}.`;
}

/** " Bruno e Caio subiram da lista de espera.", para o fim do status; '' se ninguém subiu. */
function promotedText(promoted: readonly string[]): string {
  const names = promoted.map(first);
  if (names.length === 0) return '';
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0];
  return ` ${list} ${names.length === 1 ? 'subiu' : 'subiram'} da lista de espera.`;
}

/**
 * Status depois de a pessoa responder. `seen` = o jogo como a tela mostrava no toque: se havia vaga e o banco
 * respondeu espera, as vagas encheram nesse meio-tempo. `promoted` = nomes de quem subiu.
 */
export function myStatus(seen: Counts, answer: Answer, wait: number | null, promoted: readonly string[]): string {
  const up = promotedText(promoted);
  if (answer === 'out') return `Resposta salva: você não vai.${up}`;
  const text = standing(answer, wait, hasGoal(seen));
  if (!wait) return `${capital(text)}.${up}`;
  // Sobrava vaga e mesmo assim foi para a espera: é a prioridade do mensalista, ou alguém chegou na frente.
  if (free(seen, answer) > 0 && seen.held_until) return `Você é o ${wait}º da fila. ${heldNote(seen.held_until)}${up}`;
  return `${free(seen, answer) > 0 ? 'As vagas acabaram de encher. ' : ''}Você está ${text}.${up}`;
}

/**
 * Torcida depois de confirmar com vaga: quantos já vão, ou que a lista fechou. `seen` = o jogo como a tela mostrava no
 * toque (sem a própria resposta). Vazio quando a pessoa não confirmou ou foi para a espera.
 */
export function cheerText(seen: Pick<GameSummary, 'line_in' | 'goal_in' | 'line_spots' | 'goal_spots'>, answer: Answer, wait: number | null): string {
  if (answer === 'out' || wait) return '';
  const going = seen.line_in + seen.goal_in + 1;
  if (going === 1) return ' Você abriu a lista!';
  if (going >= seen.line_spots + seen.goal_spots) return ' A lista fechou, bora jogar!';
  return ` Já são ${going} confirmados.`;
}

/** Status depois de o dono ou o admin marcar por alguém; answer null = tirou a resposta. */
export function theirStatus(
  name: string,
  answer: Answer | null,
  wait: number | null,
  promoted: readonly string[],
  goalkeeper: boolean,
): string {
  const text = answer === null ? 'sem resposta' : answer === 'out' ? 'não vai' : standing(answer, wait, goalkeeper);
  return `${first(name)}: ${text}.${promotedText(promoted)}`;
}

/** Quem fica com a vaga se `userId` sair da lista em que está: só se ele tem vaga e há gente esperando nela. */
function nextInLine(list: readonly Presence[], userId: string): string | null {
  const me = list.find((p) => p.user_id === userId);
  if (!me || me.wait !== 0) return null;
  // Quem espera pela prioridade não herda a vaga antes do prazo.
  const waiting = list.filter((p) => p.answer === me.answer && p.wait && !p.held).sort((x, y) => x.wait! - y.wait!);
  return waiting[0]?.user_id ?? null;
}

/** "quarta, às 20h", no relógio de Brasília. */
function weekTime(iso: string): string {
  const local = toLocal(iso);
  const minute = local.slice(14, 16);
  return `${WEEKDAYS[weekdayOf(local.slice(0, 10))].toLowerCase()}, às ${Number(local.slice(11, 13))}h${minute === '00' ? '' : minute}`;
}

export const heldNote = (until: string) => `As vagas abrem para todos ${weekTime(until)}.`;
/** Antes de responder, a pessoa ainda não sabe se vai esperar. */
export const priorityNotice = (until: string) =>
  `Mensalistas têm prioridade até ${weekTime(until)}. Depois vale a ordem de chegada.`;

/** Pergunta antes de um toque que faz a própria pessoa perder a vaga; null = um toque basta. */
export function loseQuestion(
  game: Counts,
  list: readonly Presence[],
  userId: string,
  next: Answer,
  names: Names,
): { question: string; confirm: string } | null {
  const me = list.find((p) => p.user_id === userId);
  if (!me || me.wait !== 0 || me.answer === next) return null;
  // Desistir depois do prazo fica registrado: perguntar mesmo sem ninguém esperando.
  if (next === 'out' && game.late && game.late_from) {
    const heir = nextInLine(list, userId);
    const name = heir === null ? undefined : names.get(heir);
    return {
      question: `O prazo para desistir era ${weekTime(game.late_from)}. Vai contar como desistência tardia.${name === undefined ? '' : ` Sua vaga vai para ${first(name)}.`}`,
      confirm: 'Desistir mesmo assim',
    };
  }
  if (next !== 'out' && free(game, next) <= 0) {
    const [to, from] = next === 'goal' ? ['do gol', 'na linha'] : ['da linha', 'no gol'];
    return {
      question: `As vagas ${to} encheram. Você perde a vaga ${from} e entra na lista de espera ${to}.`,
      confirm: `Ir para a espera ${to}`,
    };
  }
  const heir = nextInLine(list, userId);
  if (heir === null) return null;
  const name = names.get(heir); // pode ter entrado no time depois que a tela carregou
  const who = `${name === undefined ? '' : `${first(name)}, `}o próximo da lista de espera`;
  return {
    question: `Sua vaga vai para ${who}. Se mudar de ideia, você entra no fim da fila.`,
    confirm: 'Liberar minha vaga',
  };
}

/** "Se Ana sair, a vaga vai para Bruno.", no painel do dono; null = ninguém espera por esta vaga. */
export function leaveNote(list: readonly Presence[], userId: string, names: Names): string | null {
  const heir = nextInLine(list, userId);
  const [who, next] = heir === null ? [] : firsts([userId, heir], names);
  return next === undefined ? null : `Se ${who} sair, a vaga vai para ${next}.`;
}

/** Quem muda de situação com as vagas novas (resultado de lineShift); null = ninguém. */
export function shiftText(shift: { down: readonly string[]; up: readonly string[] }, names: Names): string | null {
  const down = firsts(shift.down, names);
  const up = firsts(shift.up, names);
  if (down.length) return `${down.length === 1 ? 'Vai' : 'Vão'} para a lista de espera: ${down.join(', ')}.`;
  if (up.length) return `${up.length === 1 ? 'Sobe' : 'Sobem'} da lista de espera: ${up.join(', ')}.`;
  return null;
}

/** Formação nova com jogo aberto; null = o total de vagas não muda. */
export function placesChange(from: number, to: number): string | null {
  return from === to ? null : `O jogo aberto passa de ${from} para ${to} vagas.`;
}

export function lastGameNote(when: string, confirmed: number): string {
  const who = confirmed === 0 ? '' : `, com ${count(confirmed, 'confirmado', 'confirmados')}`;
  return `Último jogo: ${gameDay(when)}${who}. Abrir o próximo começa uma lista nova.`;
}

/** "Jogo aberto: qui, 17/12 às 20:00, 14 vagas." `spots` = total de vagas. */
export function savedText(what: 'aberto' | 'atualizado', when: string, spots: number): string {
  return `Jogo ${what}: ${gameDate(when)}, ${spots} vagas.`;
}

export function cancelledText(when: string): string {
  return `Jogo de ${gameDate(when)} cancelado.`;
}

/** O jogo semanal que abre ao cancelar `when`: 7 dias depois, pulando semanas até passar de `now` (igual a cancel_team_game). */
export function weekAfter(when: string, now: string): string {
  const local = toLocal(when);
  const time = local.slice(11, 16);
  let day = addDays(local.slice(0, 10), 7);
  while (`${day}T${time}` <= now) day = addDays(day, 7);
  return `${day}T${time}`;
}

export function cancelQuestion(when: string, weekly: boolean, now: string): string {
  const next = weekly ? ` O da semana seguinte, ${gameDate(weekAfter(when, now))}, já fica aberto, com a lista vazia.` : '';
  return `Cancelar o jogo de ${gameDate(when)}? A lista de presença é apagada e o time vê que foi cancelado.${next}`;
}

/** Horas depois do horário em que o jogo vira passado (igual a game_phase no banco). */
export const PAST_HOURS = 4;

/** Aviso do jogo que já começou: por que ele ainda está na tela e quando sai (e abre o próximo, se for semanal). */
export function startedNote(when: string, weekly: boolean): string {
  const end = toLocal(new Date(Date.parse(when) + PAST_HOURS * 3_600_000).toISOString());
  const at = `${gameDay(end)} às ${end.slice(11)}`;
  const next = weekly ? 'o jogo da semana seguinte abre' : 'você pode abrir o próximo';
  return `Este jogo já começou. Ele fica aqui até ${at}, para corrigir presenças e placar; depois ${next}.`;
}

export function stopQuestion(when: string): string {
  return `Cancelar o jogo de ${gameDate(when)} e parar de repetir? A lista de presença é apagada e nenhum jogo da semana seguinte abre. Para voltar a repetir, abra um jogo novo e marque "toda semana".`;
}

export function closeQuestion(when: string, weekly = false): string {
  const next = weekly ? 'o da semana seguinte abre com a lista vazia.' : 'você pode abrir o próximo.';
  return `Encerrar o jogo de ${gameDay(when)}? A lista de presença sai da tela e ${next}`;
}

const DAYS = ['todo domingo', 'toda segunda', 'toda terça', 'toda quarta', 'toda quinta', 'toda sexta', 'todo sábado'];

/** "toda terça", pelo dia de `when` (data do banco, local ou só "AAAA-MM-DD"); "toda semana" sem data. */
export function everyWeek(when: string): string {
  if (!when) return 'toda semana';
  const day = /^\d{4}-\d{2}-\d{2}$/.test(when) ? when : toLocal(when).slice(0, 10);
  return DAYS[new Date(utc(day)).getUTCDay()] ?? 'toda semana';
}

/** Tag do jogo semanal: "Toda terça". */
export const weeklyTag = (when: string) => capital(everyWeek(when));

/** Jogo semanal só daqui a mais de 7 dias: as semanas do meio foram puladas (canceladas). `now` é uma data local. */
export function skippedNote(when: string, now: string): string | null {
  const days = (utc(toLocal(when).slice(0, 10)) - utc(now.slice(0, 10))) / 86_400_000;
  return days > 7 ? `Sem jogo nas semanas anteriores: o próximo é ${gameDay(when)}.` : null;
}

/** Texto que leva o link fixo da presença para o grupo. Sem jogo, só o convite a confirmar. */
export function presenceText(team: string, game: { starts_at: string; place: string } | null, url: string): string {
  const what = game ? `Jogo ${gameDate(game.starts_at)} em ${game.place}` : `Jogo do ${team}`;
  return `${what}. Confirma presença: ${url}`;
}

/** Tag do time com jogo aberto, em "Seus times". */
export function teamGameTag(game: Pick<GameSummary, 'my_answer' | 'my_wait'>): string {
  if (game.my_answer === null) return 'Responder';
  if (game.my_answer === 'out') return 'Não vai';
  return game.my_wait ? `Espera: ${game.my_wait}º` : 'Você vai';
}

/** Linha do jogo no alto do sorteio. */
export function drawHeader(when: string, confirmed: number): string {
  const who = confirmed === 0 ? 'ninguém confirmou ainda' : count(confirmed, 'confirmado', 'confirmados');
  return `Jogo de ${gameDate(when)}: ${who}.`;
}

// ───────── Erros ─────────

export const GAME_STARTED = 'O jogo já começou. Só o dono e os administradores do time mudam a lista agora.';

/** Alguém saiu do time enquanto o dono ou o admin marcava a presença dele (P0002 e 23503). */
export function goneText(name: string): string {
  return `${first(name)} saiu do time. Recarregue a página.`;
}

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
const GAME_OPEN = 'Já existe um jogo aberto neste time. Recarregue a página.';
const GAME_OVER = 'Este jogo foi cancelado ou encerrado. Recarregue a página.';
const NOT_MEMBER = 'Você não está mais neste time.';
const ONLY_OWNER = 'Só o dono e os administradores do time podem mudar o jogo.';
const ONLY_ADMIN = 'Só o admin pode mudar este time.';
// `código:ação:quem` vale antes de `código:ação`. Map (e não objeto) para que chaves como '__proto__' nunca
// encontrem nada.
const ERRORS: ReadonlyMap<string, string> = new Map([
  ['PT409:jogo', GAME_OPEN],
  ['23505:jogo', GAME_OPEN], // índice de um jogo aberto por time
  ['PT410:jogo', GAME_OVER],
  ['PT410:presenca', GAME_OVER],
  ['PT423:presenca', GAME_STARTED],
  ['42501:jogo', ONLY_OWNER],
  ['42501:jogo:admin', ONLY_ADMIN],
  ['42501:presenca', ONLY_OWNER],
  ['42501:presenca:admin', ONLY_ADMIN],
  ['42501:presenca:jogador', NOT_MEMBER],
  ['P0002:presenca:jogador', NOT_MEMBER],
  ['23503:presenca:jogador', NOT_MEMBER],
  ['22023:jogo', DATE_ERRORS.passou],
  ['22023:presenca', 'Este esporte não tem mais goleiro. Recarregue a página.'],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function gameError(code: string | undefined, who: GameWho, scope: 'jogo' | 'presenca'): string {
  return ERRORS.get(`${code}:${scope}:${who}`) ?? ERRORS.get(`${code}:${scope}`) ?? GENERIC;
}
