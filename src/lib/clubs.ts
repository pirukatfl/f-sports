// Time do coração: tipos e validação. Sem imports: carregado direto pelo Node nos testes.
export const PATTERNS = ['solid', 'vertical', 'horizontal', 'diagonal', 'half'] as const;
export type Pattern = (typeof PATTERNS)[number];

export const PATTERN_LABEL: Record<Pattern, string> = {
  solid: 'Lisa',
  vertical: 'Listras verticais',
  horizontal: 'Listras horizontais',
  diagonal: 'Faixa diagonal',
  half: 'Metade e metade',
};

export type Club = { key: string; name: string; state: string; city: string; pattern: Pattern; colors: string[]; active: boolean; crest_url: string | null };

export const CLUB_FIELDS = 'key, name, state, city, pattern, colors, active, crest_url';

const HEX = /^#[0-9A-Fa-f]{6}$/;
export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v);
export const isPattern = (v: unknown): v is Pattern => typeof v === 'string' && (PATTERNS as readonly string[]).includes(v);
export const isClubKey = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v);

/** De 1 a 3 cores válidas, ou null. */
export function parseColors(values: unknown[]): string[] | null {
  const cols = values.filter((v) => typeof v === 'string' && v !== '').map((v) => (v as string).trim());
  return cols.length >= 1 && cols.length <= 3 && cols.every(isHex) ? cols : null;
}

export function cleanClubName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const n = v.trim();
  const len = Array.from(n).length;
  return len >= 2 && len <= 60 ? n : null;
}

export const isState = (v: unknown): v is string => typeof v === 'string' && /^[A-Z]{2}$/.test(v);

/** Sem acento e em minúsculas, para a busca. */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Endereço do escudo: arquivo em /escudos ou https. Vazio = sem escudo (null); inválido = undefined. */
export function parseCrest(v: unknown): string | null | undefined {
  if (typeof v !== 'string' || v.trim() === '') return null;
  const u = v.trim();
  return u.length <= 200 && /^(\/escudos\/[a-z0-9-]+\.(svg|png)|https:\/\/\S+)$/.test(u) ? u : undefined;
}
