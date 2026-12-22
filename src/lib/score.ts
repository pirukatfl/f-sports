// Placar do jogo (vermelho = Time A, azul = Time B). Quem decide é set_game_score; aqui só formato e textos.

export type Score = { a: number; b: number };

export const SCORE_MAX = 99;

/** Aceita só inteiros de 0 a 99. */
export const clampScore = (n: number) => (Number.isFinite(n) ? Math.min(SCORE_MAX, Math.max(0, Math.trunc(n))) : 0);

/** Linha de game_score (a função não devolve linha sem placar). */
export function normalizeScore(rows: unknown): Score | null {
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row !== 'object') return null;
  const { score_a: a, score_b: b } = row as { score_a?: unknown; score_b?: unknown };
  return Number.isInteger(a) && Number.isInteger(b) ? { a: a as number, b: b as number } : null;
}

export function scoreText(s: Score): string {
  if (s.a === s.b) return `Empate em ${s.a} a ${s.b}`;
  return s.a > s.b ? `Vermelho venceu por ${s.a} a ${s.b}` : `Azul venceu por ${s.b} a ${s.a}`;
}

const SCORE_ERRORS: Record<string, string> = {
  '42501': 'Só o dono ou um administrador do time grava o placar.',
  '22023': 'Placar inválido. Use de 0 a 99 gols.',
  PT409: 'O placar vale só com o jogo em andamento. Recarregue a página.',
  P0002: 'Jogo não encontrado. Recarregue a página.',
};
export const scoreError = (code: unknown) =>
  typeof code === 'string' && Object.hasOwn(SCORE_ERRORS, code) ? SCORE_ERRORS[code] : 'Não foi possível salvar o placar. Tente de novo.';
export const scoreDone = (s: Score | null) => (s ? 'Placar salvo.' : 'Placar apagado.');

/** Texto do resumo da rodada para o grupo: dia, placar, quantos jogaram e o MVP (só quando a votação já fechou). */
export function roundSummary(team: string, day: string, score: Score, played: number, mvps: readonly string[]): string {
  const lines = [`⚽ ${team} · ${day}`, `Vermelho ${score.a} × ${score.b} Azul. ${scoreText(score)}.`];
  if (played > 0) lines.push(`${played} ${played === 1 ? 'jogador' : 'jogadores'} em campo.`);
  if (mvps.length > 0) lines.push(`${mvps.length === 1 ? 'MVP' : 'MVPs'}: ${mvps.join(', ')} 👑`);
  return lines.join('\n');
}
