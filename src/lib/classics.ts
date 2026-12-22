// Clássico do time: tipos e validação. Sem imports de runtime: carregado direto pelo Node nos testes.
import type { ClubMini } from './types.ts';

export const SCOPES = ['nacional', 'estadual', 'regional'] as const;
export type Scope = (typeof SCOPES)[number];
export const SCOPE_LABEL: Record<Scope, string> = { nacional: 'Nacional', estadual: 'Estadual', regional: 'Regional' };

export type Classic = { id: string; name: string; state: string; scope: Scope; a: ClubMini | null; b: ClubMini | null };

/** Select do PostgREST: o clássico com os dois clubes (as duas chaves estrangeiras de `classics` para `clubs`). */
export const CLASSIC_SELECT =
  'id, name, state, scope, a:clubs!classics_club_a_fkey(key, name, pattern, colors, crest_url), b:clubs!classics_club_b_fkey(key, name, pattern, colors, crest_url)';

export const isScope = (v: unknown): v is Scope => typeof v === 'string' && (SCOPES as readonly string[]).includes(v);

export function cleanClassicName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.trim();
  const len = Array.from(n).length;
  return len >= 2 && len <= 80 ? n : null;
}

/** "Grêmio x Internacional" */
export const versus = (c: Pick<Classic, 'a' | 'b'>) => `${c.a?.name ?? '?'} x ${c.b?.name ?? '?'}`;

/** O PostgREST devolve o objeto embutido como objeto (FK única) ou lista; normaliza. */
export function normalizeClassics(rows: unknown): Classic[] {
  const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
  return ((rows ?? []) as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    state: String(r.state),
    scope: isScope(r.scope) ? r.scope : 'estadual',
    a: one(r.a as ClubMini | ClubMini[] | null),
    b: one(r.b as ClubMini | ClubMini[] | null),
  }));
}

export const CLASSIC_ERRORS: Record<string, string> = {
  '42501': 'Só o dono ou um administrador do time escolhe o clássico.',
  P0002: 'Clássico ou time não encontrado. Recarregue a página.',
};
export const classicError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(CLASSIC_ERRORS, code) ? CLASSIC_ERRORS[code] : 'Não foi possível salvar o clássico. Tente de novo.';
export const classicDone = (has: boolean) => (has ? 'Clássico do time salvo.' : 'Clássico do time removido.');

export const GAME_CLASSIC_ERRORS: Record<string, string> = {
  '42501': 'Só o dono ou um administrador do time marca o jogo como clássico.',
  '23514': 'Escolha o clássico do time antes de marcar o jogo.',
  PT409: 'Este jogo já terminou. Recarregue a página.',
  P0002: 'Jogo não encontrado. Recarregue a página.',
};
export const gameClassicError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(GAME_CLASSIC_ERRORS, code) ? GAME_CLASSIC_ERRORS[code] : 'Não foi possível salvar. Tente de novo.';
export const gameClassicDone = (on: boolean) => (on ? 'Jogo marcado como clássico.' : 'Jogo desmarcado como clássico.');

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Cor de cada lado quando o jogo é o clássico: a primeira cor da bandeira de cada clube (Time A = clube A, Time B = clube B,
 * como o sorteio com torcida). Null se faltar um clube ou uma cor válida: aí valem o vermelho e o azul de sempre.
 */
export function classicColors(c: Pick<Classic, 'a' | 'b'> | null | undefined): { a: string; b: string } | null {
  const a = c?.a?.colors?.[0];
  const b = c?.b?.colors?.[0];
  return a && b && HEX.test(a) && HEX.test(b) ? { a, b } : null;
}
