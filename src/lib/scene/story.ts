/** Roteiro da página inicial (FS-18): onde cada boneco está em cada passo. Puro, sem three, para poder testar.
 *  Unidades da cena: quadra de 20 (x) por 10 (z), centro em 0,0. `face` é o giro em radianos (0 = olhando para +z). */

export const STEPS = 5; // turma · link · respostas · sorteio · jogo e MVP
export const PLAYERS = 12;

export type Shirt = 'home' | 'away' | 'rest' | 'host';
export type Mark = 'none' | 'yes' | 'wait';
export type Pose = { x: number; z: number; y: number; face: number; shirt: Shirt; mark: Mark };
/** Os dois times do sorteio: o primeiro de cada lista vai no gol. Quem sobra fica no banco. */
export type Teams = { home: number[]; away: number[] };

export const FIRST_TEAMS: Teams = { home: [0, 2, 3, 4, 5], away: [1, 6, 7, 8, 9] };
/** Quem leva a coroa no último passo. */
export const MVP = 5;

const HALF = Math.PI / 2;
// Formação 1-2-1 mais goleiro, lado esquerdo atacando para a direita; o outro lado é o espelho.
const SPOTS: [number, number][] = [[-8.6, 0], [-6, 0], [-3.8, -3.2], [-3.8, 3.2], [-1.6, 0]];
// Turma chegando pelo link: uma fila que vem de fora da quadra até perto de quem organiza.
const PATH: [number, number][] = [
  [-1.6, 1.4], [-3, 2.6], [-4.6, 3.4], [-6.4, 4], [-8.2, 4.6], [-9.6, 6], [2, -1.8], [3.6, -2.8], [5.4, -3.6], [7.2, -4.2], [8.8, -5.4],
];
const BENCH: [number, number][] = [[-1.2, 5.9], [1.2, 5.9]];

/** Sorteia de novo: um goleiro para cada lado, linha embaralhada, e nunca o mesmo resultado de antes. */
export function sortTeams(previous: Teams, random: () => number = Math.random): Teams {
  const shuffle = <T>(list: T[]) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const keepers = shuffle([0, 1]);
  const line = shuffle([2, 3, 4, 5, 6, 7, 8, 9]);
  const next = { home: [keepers[0], ...line.slice(0, 4)], away: [keepers[1], ...line.slice(4)] };
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((n) => b.includes(n));
  if (same(next.home, previous.home)) return { home: [next.home[0], ...next.away.slice(1)], away: [next.away[0], ...next.home.slice(1)] };
  return next;
}

/** Onde o boneco `i` (0..11) está no passo `step`. */
export function pose(step: number, i: number, teams: Teams): Pose {
  const side = teams.home.includes(i) ? 'home' : teams.away.includes(i) ? 'away' : null;
  const slot = side ? teams[side].indexOf(i) : i - 10;
  const bench = (mark: Mark, shirt: Shirt): Pose => ({ x: BENCH[slot][0], z: BENCH[slot][1], y: 0, face: Math.PI, shirt, mark });
  const spot = (): [number, number] => {
    const [x, z] = SPOTS[slot];
    return side === 'home' ? [x, z] : [-x, -z];
  };

  if (step === 1) {
    if (i === 0) return { x: 0, z: 0, y: 0, face: -0.6, shirt: 'host', mark: 'yes' };
    const [x, z] = PATH[i - 1];
    return { x, z, y: 0, face: Math.atan2(-x, -z), shirt: 'rest', mark: 'none' };
  }
  if (step === 2) {
    // A lista: duas filas de cinco com vaga e dois na espera, fora da quadra.
    if (i >= 10) return { x: -1.2 + (i - 10) * 2.4, z: 5.9, y: 0, face: 0, shirt: 'rest', mark: 'wait' };
    return { x: -5.2 + (i % 5) * 2.6, z: i < 5 ? -1.8 : 1.8, y: 0, face: 0, shirt: 'rest', mark: 'yes' };
  }
  if (step === 4) {
    if (i === MVP) return { x: 0, z: 0.4, y: 1, face: 0, shirt: side ?? 'rest', mark: 'none' };
    if (!side) return bench('none', 'rest');
    // Roda em volta de quem ganhou o voto, com a frente livre para a câmera.
    const order = [...teams.home, ...teams.away].filter((n) => n !== MVP).indexOf(i);
    const a = Math.PI * (0.62 + (order / 8) * 1.76);
    const x = Math.cos(a) * 4.4;
    const z = 0.4 + Math.sin(a) * 3.4;
    return { x, z, y: 0, face: Math.atan2(-x, 0.4 - z), shirt: side, mark: 'none' };
  }
  // Passos 0 (capa) e 3 (sorteio): os times em campo.
  if (!side) return bench('none', 'rest');
  const [x, z] = spot();
  return { x, z, y: 0, face: side === 'home' ? HALF : -HALF, shirt: side, mark: 'none' };
}

/** Passo fracionário (0..n-1) pela linha de leitura entre os centros dos textos, em pixels de tela. */
export function progressAt(centers: number[], line: number): number {
  if (centers.length === 0 || line <= centers[0]) return 0;
  for (let i = 1; i < centers.length; i++) {
    if (line < centers[i]) {
      const t = (line - centers[i - 1]) / (centers[i] - centers[i - 1]);
      // Metade do caminho parado em cada passo: a cena descansa enquanto se lê e anda entre um texto e outro.
      return i - 1 + Math.min(1, Math.max(0, (t - 0.25) * 2));
    }
  }
  return centers.length - 1;
}
