// Regra do nome de exibição (D-02). Sem imports: este módulo é carregado direto pelo Node nos testes.
export const NAME_MIN = 2;
export const NAME_MAX = 40;

/** Nome sem espaços nas pontas, ou null se inválido. Conta code points, como o char_length do Postgres. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const name = v.trim();
  const len = Array.from(name).length;
  return len >= NAME_MIN && len <= NAME_MAX ? name : null;
}
