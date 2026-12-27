// Temporada (fase 17): textos e contas das conquistas e da retrospectiva. Sem imports de runtime (o Node carrega direto
// nos testes). Quem ganhou o quê é o banco que diz (player_badges, team_badges).

export type BadgeKey = 'seguidos' | 'primeiro' | 'fechou' | 'paredao' | 'trouxe' | 'cinquenta';
export type BadgeRow = { badge: string; earned_at: string | null; progress: number; target: number };

/** Cada conquista em uma frase. A ordem é a de exibição. */
export const BADGES: Record<BadgeKey, { name: string; how: string }> = {
  seguidos: { name: '5 seguidos', how: 'Jogar 5 jogos seguidos do time.' },
  primeiro: { name: 'Primeiro da lista', how: 'Ser o primeiro a confirmar num jogo.' },
  fechou: { name: 'Fechou o time', how: 'Pegar a última vaga de linha de um jogo.' },
  paredao: { name: 'Paredão', how: 'Terminar 5 partidas no gol sem levar gol.' },
  trouxe: { name: 'Trouxe gente nova', how: 'Trazer alguém pelo convite ou levar um convidado que jogue.' },
  cinquenta: { name: '50 jogos', how: 'Jogar 50 jogos no mesmo time.' },
};

export const isBadge = (k: string): k is BadgeKey => Object.hasOwn(BADGES, k);
const known = (rows: readonly BadgeRow[]) => rows.filter((r) => isBadge(r.badge)) as (BadgeRow & { badge: BadgeKey })[];

export const earnedBadges = (rows: readonly BadgeRow[]) => known(rows).filter((r) => r.earned_at !== null);

/** Só a próxima mais perto: a não ganha com mais avanço; empate = a primeira da lista. Null = ganhou todas. */
export function nextBadge(rows: readonly BadgeRow[]) {
  let best: (BadgeRow & { badge: BadgeKey }) | null = null;
  for (const r of known(rows)) {
    if (r.earned_at !== null || r.target <= 0) continue;
    if (!best || r.progress / r.target > best.progress / best.target) best = r;
  }
  return best;
}

export const progressText = (r: Pick<BadgeRow, 'progress' | 'target'>) => (r.target > 1 ? `${r.progress} de ${r.target}` : '');
