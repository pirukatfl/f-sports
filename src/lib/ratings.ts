// Regras puras das notas por habilidade (fase 3). Sem imports: este módulo é carregado direto pelo Node nos testes.

/** Escala das notas (D-01) e posição inicial do range sem nota salva (UI-SPEC). */
export const MIN = 40;
export const MAX = 99;
export const START = 70;

/** Habilidade de um esporte, na ordem do banco. `short` só existe se o dado trouxer o código curto. */
export type Skill = { key: string; label: string; short: string | null };
/** Valor por habilidade; null = "Não sei" (nenhuma linha gravada, D-03). */
export type RatingValues = Record<string, number | null>;
/** Estado das Server Actions de nota (useActionState). */
export type RatingState = { ok: null } | { ok: true; cleared: boolean } | { ok: false; error: string };

/** Nota enviada pelo formulário: só dois dígitos ASCII de 40 a 99; o resto é undefined. */
export function parseScore(v: unknown): number | undefined {
  if (typeof v !== 'string' || !/^[0-9]{2}$/.test(v)) return undefined;
  const n = Number(v);
  return n >= MIN && n <= MAX ? n : undefined;
}

/**
 * Lê os campos só das habilidades permitidas (nunca as chaves do próprio formulário).
 * `s.{key}` = nota (vai para `set`); `c.{key}` = "Não sei" explícito sobre uma nota salva (vai para `clear`);
 * nenhum dos dois = habilidade inalterada (nunca apaga: o formulário pode ter vindo de uma leitura antiga).
 * Com os dois campos vale a nota. Qualquer nota inválida rejeita o formulário inteiro (null).
 */
export function parseRatings(
  form: { get(name: string): unknown },
  keys: readonly string[],
): { set: { skill: string; score: number }[]; clear: string[] } | null {
  const set: { skill: string; score: number }[] = [];
  const clear: string[] = [];
  for (const key of keys) {
    const v = form.get('s.' + key);
    if (v === null || v === undefined) {
      const c = form.get('c.' + key);
      if (c !== null && c !== undefined) clear.push(key);
      continue;
    }
    const score = parseScore(v);
    if (score === undefined) return null;
    set.push({ skill: key, score });
  }
  return { set, clear };
}

/** O formulário leva alguma nota (`s.`) ou algum "Não sei" explícito (`c.`)? Sem isso não há o que enviar. */
export function hasRatingFields(form: { keys(): Iterable<string> }): boolean {
  for (const k of form.keys()) if (k.startsWith('s.') || k.startsWith('c.')) return true;
  return false;
}

/** Mesma regra do check de sports.key no banco. */
export function isSportKey(v: unknown): v is string {
  return typeof v === 'string' && /^[a-z][a-z0-9_]{1,29}$/.test(v);
}

const PEER_GENERIC = 'Não foi possível enviar a avaliação. Verifique a conexão e tente de novo.';
const SELF_GENERIC = 'Não foi possível salvar a autoavaliação. Tente de novo.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const PEER_ERRORS = new Map<string, string>([
  ['42501', 'Você só pode avaliar colegas dos seus times.'],
  ['23514', 'As notas vão de 40 a 99.'],
  ['23503', 'Esse jogador não está mais no time. A lista foi atualizada.'],
]);
const SELF_ERRORS = new Map<string, string>([['23514', 'As notas vão de 40 a 99.']]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function ratingError(code: string | undefined, scope: 'peer' | 'self'): string {
  const map = scope === 'peer' ? PEER_ERRORS : SELF_ERRORS;
  const generic = scope === 'peer' ? PEER_GENERIC : SELF_GENERIC;
  return (code !== undefined && map.get(code)) || generic;
}

export const NOTHING_RATED = 'Dê nota a pelo menos uma habilidade.';
/** Sem usuário na Server Action: a sessão expirou (não é falta de permissão). */
export const SESSION_EXPIRED = 'Sua sessão expirou. Entre de novo.';
export const SELF_RATE = 'Você não pode avaliar a si mesmo.';
export const SELF_SAVED = 'Autoavaliação salva.';
/** Sucesso quando todas as notas enviadas eram "Não sei" sobre notas salvas (elas foram apagadas). */
export const SELF_CLEARED = 'Notas da autoavaliação apagadas.';
/** Upsert gravou, mas o delete dos "Não sei" falhou (as duas escritas não são atômicas). */
export const PARTIAL_SAVE = 'As notas foram salvas, mas as marcadas "Não sei" não foram apagadas. Envie de novo.';

/** Média sem arredondar; null sem valores. */
export function mean(ns: number[]): number | null {
  if (ns.length === 0) return null;
  return ns.reduce((a, b) => a + b, 0) / ns.length;
}

/** Nota geral inteira (D-02): média das médias sem arredondar, arredondada uma vez só. */
export function overall(ns: number[]): number | null {
  const m = mean(ns);
  return m === null ? null : Math.round(m);
}

/** Número inteiro para exibir; `empty` quando não há nota ('-' em tabelas, '--' nos campos de nota). */
export function fmt(n: number | null, empty = '-'): string {
  return n === null ? empty : String(Math.round(n));
}

/** "Sua nota geral" ao vivo: média inteira só das habilidades dadas que têm nota. */
export function liveScore(values: RatingValues, keys: readonly string[]): number | null {
  const ns: number[] = [];
  for (const k of keys) {
    const v = Object.hasOwn(values, k) ? values[k] : null;
    if (typeof v === 'number') ns.push(v);
  }
  return overall(ns);
}

/** Valores iniciais do formulário: toda habilidade presente, null sem linha salva. */
export function initialValues(keys: readonly string[], rows: { skill: string; score: number }[]): RatingValues {
  const out: RatingValues = {};
  for (const k of keys) out[k] = rows.find((r) => r.skill === k)?.score ?? null;
  return out;
}

/** Mínimo de colegas que deram nota numa habilidade para a média do time contar (pedido do usuário, 2026-12-11). */
export const MIN_VOTES = 2;

/** De onde vem a nota exibida: média dos colegas ("time") ou autoavaliação ("auto"). */
export type ScoreSource = 'time' | 'auto';
export const SOURCE_LABEL: Record<ScoreSource, string> = { time: 'Time', auto: 'Auto' };

/** Nota exibida do jogador: média do time se houver; senão a autoavaliação; senão nada. */
export function shownScore(team: number | null, self: number | null): { score: number | null; source: ScoreSource | null } {
  if (team !== null) return { score: team, source: 'time' };
  if (self !== null) return { score: self, source: 'auto' };
  return { score: null, source: null };
}

/** Linha da ficha: autoavaliação e média dos colegas (sem arredondar) por habilidade.
 *  `avg` só existe com MIN_VOTES votos ou mais. */
export type SheetRow = { key: string; label: string; short: string | null; self: number | null; avg: number | null; votes: number };
/** Dados simples e serializáveis da ficha (passam do servidor para o cliente). */
export type SheetData = {
  rows: SheetRow[];
  team: number | null;
  self: number | null;
  votes: number;
  shown: number | null;
  source: ScoreSource | null;
};

/**
 * Ficha de um jogador num time. `team` e `self` são as notas gerais inteiras (D-02).
 * `votes` = maior número de votos de uma habilidade: o agregado nunca revela avaliadores distintos.
 */
export function buildSheet(
  skills: Skill[],
  selfRows: { user_id: string; skill: string; score: number }[],
  avgRows: { user_id: string; skill: string; avg_score: number | string; votes: number }[],
  userId: string,
): SheetData {
  const rows: SheetRow[] = skills.map((k) => {
    const s = selfRows.find((r) => r.user_id === userId && r.skill === k.key);
    const a = avgRows.find((r) => r.user_id === userId && r.skill === k.key);
    // PostgREST pode mandar numeric como texto.
    const avg = a ? Number(a.avg_score) : NaN;
    return {
      key: k.key,
      label: k.label,
      short: k.short,
      self: s ? s.score : null,
      // Média de um só colega não conta (e revelaria a nota dele): só com MIN_VOTES ou mais.
      avg: Number.isFinite(avg) && a && a.votes >= MIN_VOTES ? avg : null,
      votes: a ? a.votes : 0,
    };
  });
  const avgs = rows.flatMap((r) => (r.avg === null ? [] : [r.avg]));
  const selfs = rows.flatMap((r) => (r.self === null ? [] : [r.self]));
  const team = overall(avgs);
  const self = overall(selfs);
  return {
    rows,
    team,
    self,
    votes: rows.reduce((m, r) => Math.max(m, r.votes), 0),
    ...shownFields(team, self),
  };
}

function shownFields(team: number | null, self: number | null) {
  const { score, source } = shownScore(team, self);
  return { shown: score, source };
}

/** Média do time por habilidade, só das habilidades com MIN_VOTES votos ou mais. */
export function countedAverages(rows: { avg_score: number | string; votes: number }[]): number[] {
  return rows.flatMap((r) => {
    const n = Number(r.avg_score);
    return Number.isFinite(n) && r.votes >= MIN_VOTES ? [n] : [];
  });
}

/** `n` = maior número de votos de uma habilidade, não de pessoas: o texto diz o que é contado (WR-03). */
function perSkill(n: number): string {
  return n === 1 ? 'Até 1 voto por habilidade' : `Até ${n} votos por habilidade`;
}

/** Linha de votos da ficha. */
export function sheetVotes(n: number): string {
  return n <= 0 ? 'Ainda sem notas dos colegas' : perSkill(n);
}

/** Linha de votos da "Média por time" em /perfil. */
export function teamVotes(n: number): string {
  return n <= 0 ? 'Ninguém avaliou você ainda' : perSkill(n);
}

/** Número com dois dígitos ("07"). */
export function two(n: number): string {
  return String(n).padStart(2, '0');
}

/** "nº 07 · ALA", com textos para número e posição ausentes. */
export function shirtLine(number: number | null, position: string | null): string {
  return `${number != null ? `nº ${two(number)}` : 'sem número'} · ${position ?? 'sem posição'}`;
}

/** Nome acessível de um colega na lista de /avaliar. */
export function colleagueLabel(name: string, number: number | null, position: string | null, given: number | null): string {
  const num = number != null ? `número ${two(number)}` : 'sem número';
  const state = given == null ? 'pendente' : `sua nota ${given}`;
  return `${name}, ${position ?? 'sem posição'}, ${num}: ${state}`;
}

/** Nova lista: pendentes primeiro, depois avaliados; em cada grupo por nome (pt-BR). */
export function orderColleagues<T extends { name: string; given: number | null }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const pa = a.given == null ? 0 : 1;
    const pb = b.given == null ? 0 : 1;
    return pa - pb || a.name.localeCompare(b.name, 'pt-BR');
  });
}

/** Próximo colega pendente que não é o atual. */
export function nextPending<T extends { user_id: string; given: number | null }>(ordered: T[], currentId: string): T | undefined {
  return ordered.find((c) => c.given == null && c.user_id !== currentId);
}

/** Sucesso ao avaliar um colega (ou ao apagar todas as notas dadas a ele). */
export function peerSaved(first: string, cleared: boolean): string {
  return cleared ? `Suas notas para ${first} foram apagadas.` : `Avaliação de ${first} salva.`;
}

/** Time escolhido (D-06): o da URL, senão o do cookie, senão o primeiro. Pertinência em array, nunca objeto. */
export function pickTeamId(ids: readonly string[], fromUrl?: string, fromCookie?: string): string | undefined {
  if (fromUrl !== undefined && ids.includes(fromUrl)) return fromUrl;
  if (fromCookie !== undefined && ids.includes(fromCookie)) return fromCookie;
  return ids[0];
}

/** Habilidade com o estado, para a aba Notas do painel (que mostra também as desativadas). */
export type NoteSkill = Skill & { active: boolean };
export type NoteLine = NoteSkill & { score: number };

/**
 * As notas de um autor, na ordem da tela: habilidades ativas primeiro (na ordem do esporte), depois as desativadas,
 * depois qualquer chave que o esporte não conhece mais (sem nome próprio: vale a chave, e conta como desativada).
 * `scores` vem do banco como objeto de chave → nota; valor que não é número é ignorado.
 */
export function orderedNotes(skills: readonly NoteSkill[], scores: Record<string, unknown>): NoteLine[] {
  const known = new Set(skills.map((k) => k.key));
  const lines: NoteLine[] = [];
  const take = (k: NoteSkill) => {
    const v = Object.hasOwn(scores, k.key) ? scores[k.key] : undefined;
    if (typeof v === 'number') lines.push({ ...k, score: v });
  };
  skills.filter((k) => k.active).forEach(take);
  skills.filter((k) => !k.active).forEach(take);
  for (const key of Object.keys(scores).sort()) {
    if (!known.has(key)) take({ key, label: key, short: null, active: false });
  }
  return lines;
}

// ───────── Notas abertas no time (D-15) ─────────
// Todos os textos ficam aqui para o dono, o jogador e o aviso de /avaliar dizerem as mesmas palavras.

/** Aviso de /avaliar com o time fechado (D-07). Mesma frase de sempre. */
const NOTICE_CLOSED = 'O time não vê quem deu cada nota. O administrador do app vê.';

/**
 * `p#quem-ve` de /avaliar: o que quem avalia precisa saber antes de enviar. Com as notas abertas, o dono e os
 * administradores do time veem o nome de quem deu; fechado, o texto da D-07.
 */
export function raterNotice(open: boolean, first: string): string {
  return open
    ? `Neste time, o dono e os administradores do time veem quem deu cada nota. Eles vão ver as notas que você der para ${first}, com o seu nome. O administrador do app também vê.`
    : NOTICE_CLOSED;
}

/** Cartão "Notas abertas no time": o mesmo para o dono e para o admin. */
export const RATINGS_OPEN = {
  title: 'Notas abertas no time',
  check: 'O dono e os administradores do time veem as notas',
  // Abrir mostra também as notas já dadas: a pergunta diz isso antes de gravar.
  question:
    'Abrir as notas do time? O dono e os administradores do time passam a ver quem deu cada nota e os valores, também as que foram dadas antes de hoje.',
  confirm: 'Abrir as notas',
  keep: 'Manter fechadas',
  pending: 'Abrindo…',
  group: 'Confirmar a abertura das notas do time',
} as const;

/** Página "Notas do time" e a ajuda da aba Notas do painel. */
export const TEAM_NOTES = {
  title: 'Notas do time',
  link: 'Notas do time',
  back: 'Voltar ao time',
  backList: 'Voltar aos jogadores',
  help: 'Toque num jogador para ver quem deu nota a ele. Só o dono e os administradores do time veem esta página.',
  empty: 'Ninguém do time deu nota a esta pessoa ainda.',
  closed: 'Só o dono e os administradores do time veem as notas, e só com as notas abertas.',
  missing: 'As notas do time ainda não foram liberadas no banco.',
  tabHelp: 'Neste time o dono abriu as notas: o dono e os administradores do time também veem quem deu cada nota.',
} as const;

/** Ajuda embaixo da caixa, conforme o estado salvo. */
export function ratingsOpenHelp(open: boolean): string {
  return open
    ? 'O dono e os administradores do time veem quem deu cada nota e os valores. Os outros jogadores veem só as médias.'
    : 'Hoje o time vê só as médias. Marque para o dono e os administradores do time verem quem deu cada nota.';
}

/** Resultado de gravar a escolha. */
export function ratingsOpenDone(open: boolean): string {
  return open
    ? 'Notas abertas: o dono e os administradores do time já veem quem deu cada nota.'
    : 'Notas fechadas: o time vê só as médias.';
}

const OPEN_GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const OPEN_ERRORS = new Map<string, string>([
  ['42501', 'Só o dono pode abrir ou fechar as notas do time.'],
  ['P0002', 'Este time não existe mais.'],
]);

/** Texto fixo para o erro do dono; nunca devolve texto do banco. O painel usa `adminFail(code, 'time')`. */
export function ratingsOpenError(code: string | undefined): string {
  return (code !== undefined && OPEN_ERRORS.get(code)) || OPEN_GENERIC;
}

/** Uma linha de team_player_ratings: quem deu, quando mudou por último e `scores` = { habilidade: nota }. */
export type ReceivedRow = { rater_id: string; rater_name: string; updated_at: string; scores: Record<string, unknown> | null };
export type ReceivedTag = { key: string; text: string; read: string; off: boolean };
export type ReceivedItem = { id: string; name: string; updated: string; avg: number | null; tags: ReceivedTag[] };

/**
 * "Quem te avaliou": um item por quem deu nota, na ordem recebida (o banco ordena por nome). As tags seguem
 * `orderedNotes` (ativas na ordem do esporte, depois as desativadas e as que o esporte não conhece mais, com
 * `off`). A média é a da aba Notas do painel: só das habilidades ativas, a mesma conta da média do time.
 * `updated` é o instante cru; quem mostra formata (ratingsDate, de admin-text).
 */
export function receivedList(rows: readonly ReceivedRow[], skills: readonly NoteSkill[]): ReceivedItem[] {
  return rows.map((r) => {
    const lines = orderedNotes(skills, r.scores ?? {});
    return {
      id: r.rater_id,
      name: r.rater_name,
      updated: r.updated_at,
      avg: overall(lines.filter((l) => l.active).map((l) => l.score)),
      tags: lines.map((l) => {
        const code = l.short && l.short.trim() !== '' ? l.short : l.label;
        return {
          key: l.key,
          text: l.active ? `${code} ${l.score}` : `${code} ${l.score} · desativada`,
          read: l.active ? `${l.label}, ${l.score}` : `${l.label}, ${l.score}, desativada`,
          off: !l.active,
        };
      }),
    };
  });
}
