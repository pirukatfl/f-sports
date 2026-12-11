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
 * Lê os campos `s.{key}` só das habilidades permitidas (nunca as chaves do próprio formulário).
 * Campo ausente = "Não sei" (vai para `clear`); qualquer valor inválido rejeita o formulário inteiro (null).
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
      clear.push(key);
      continue;
    }
    const score = parseScore(v);
    if (score === undefined) return null;
    set.push({ skill: key, score });
  }
  return { set, clear };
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
export const SELF_RATE = 'Você não pode avaliar a si mesmo.';
export const SELF_SAVED = 'Autoavaliação salva.';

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
