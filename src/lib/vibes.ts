// Nota rápida depois do jogo (fase 15). Sem imports de runtime (o Node carrega direto nos testes).
// Separada das habilidades: não muda a nota geral de ninguém. Quem pode e quem vê é do banco.

export const VIBES = [
  { value: 1, label: 'abaixo' },
  { value: 2, label: 'normal' },
  { value: 3, label: 'voou' },
] as const;

export const VIBE_TITLE = 'Quer dizer como foi cada um?';
export const VIBE_WHO = 'Cada um vê só a própria média, com 3 votos ou mais. O administrador do app pode ver para moderar.';

/** "Como te viram no último jogo: normal (2,3 de 3, em 4 votos)". */
export function vibeAverageText(average: number, votes: number): string {
  const label = VIBES[Math.min(3, Math.max(1, Math.round(average))) - 1].label;
  return `Como te viram no último jogo: ${label} (${average.toFixed(1).replace('.', ',')} de 3, em ${votes} votos).`;
}

const ERRORS: Record<string, string> = {
  PT410: 'A votação já fechou.',
  PT423: 'A votação abre na hora do jogo.',
  '42501': 'Só quem jogou com vaga confirmada dá nota.',
  '22023': 'Escolha alguém que jogou com você.',
};
export const vibeError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(ERRORS, code) ? ERRORS[code] : 'Não foi possível salvar. Tente de novo.';
