/** Campinho em 3D (FS-19): medidas e traços de cada desenho de quadra, em unidades da cena (x ao longo do campo,
 *  atacando para +x; z de lado a lado; centro em 0,0). Puro, sem three, para poder testar. Os desenhos e as marcas
 *  são os de `lib/courts.ts`; aqui só viram geometria. */
import { courtMarks, shapeOf } from '../courts.ts';

export type Size = { length: number; width: number };
export type Prim =
  | { k: 'rect'; x: number; z: number; w: number; d: number } // traço fino (largura w em x, d em z)
  | { k: 'ring'; x: number; z: number; r: number; start: number; len: number }
  | { k: 'net'; x: number };

/** Cor da quadra e do traço (as mesmas de `.pitch.<desenho>` no CSS). */
export const COURT_COLORS: Record<string, { floor: string; line: string }> = {
  quadra: { floor: '#17306b', line: '#dbeafe' },
  campo: { floor: '#0f6b3e', line: '#a7f3d0' },
  society: { floor: '#5fcf7b', line: '#0b3d22' },
  volei: { floor: '#c4531a', line: '#ffffff' },
  areia: { floor: '#ecd49b', line: '#4a3210' },
  futebol_areia: { floor: '#ecd49b', line: '#4a3210' },
  basquete: { floor: '#c68642', line: '#2e1a08' },
  handebol: { floor: '#0e7490', line: '#ffffff' },
};

export function courtSize(shape: unknown): Size {
  switch (shapeOf(shape)) {
    case 'campo': case 'society': case 'futebol_areia': return { length: 18, width: 12 };
    case 'basquete': return { length: 20, width: 10.7 };
    default: return { length: 20, width: 10 };
  }
}

/** Posição da vaga (x%, y% do campinho de CSS) no mundo da cena. */
export function worldOf(x: number, y: number, size: Size): [number, number] {
  return [(x / 100 - 0.5) * size.length, (y / 100 - 0.5) * size.width];
}

const T = 0.12; // espessura do traço

/** Traços do desenho, vindos das mesmas marcas do campinho de CSS. `two` = dois times no campinho. */
export function courtPrims(shape: unknown, two: boolean): Prim[] {
  const court = shapeOf(shape);
  const { length: L, width: W } = courtSize(court);
  const hl = L / 2;
  const hw = W / 2;
  const out: Prim[] = [
    { k: 'rect', x: 0, z: -hw, w: L, d: T }, { k: 'rect', x: 0, z: hw, w: L, d: T },
    { k: 'rect', x: -hl, z: 0, w: T, d: W }, { k: 'rect', x: hl, z: 0, w: T, d: W },
  ];
  const big = court === 'campo' || court === 'society' || court === 'basquete';
  const half = (side: 'l' | 'r', r: number, x: number) =>
    ({ k: 'ring', x, z: 0, r, start: side === 'l' ? -Math.PI / 2 : Math.PI / 2, len: Math.PI }) as Prim;
  for (const mark of courtMarks(court, two)) {
    const [name, side] = mark.split(' ') as [string, 'l' | 'r' | 'solo' | undefined];
    const s = side === 'l' ? -1 : 1;
    switch (name) {
      case 'mid': out.push({ k: 'rect', x: 0, z: 0, w: T, d: W }); break;
      case 'circle': out.push({ k: 'ring', x: 0, z: 0, r: W * (big ? 0.12 : 0.15), start: 0, len: Math.PI * 2 }); break;
      case 'box':
        if (court === 'quadra') out.push(half(side as 'l' | 'r', W * 0.3, s * hl));
        else {
          const bw = L * 0.14;
          const bd = W * 0.56;
          out.push({ k: 'rect', x: s * (hl - bw), z: 0, w: T, d: bd }, { k: 'rect', x: s * (hl - bw / 2), z: -bd / 2, w: bw, d: T }, { k: 'rect', x: s * (hl - bw / 2), z: bd / 2, w: bw, d: T });
        }
        break;
      case 'goal': {
        const gw = L * (court === 'handebol' ? 0.02 : 0.05);
        const gd = W * (court === 'handebol' ? 0.15 : 0.28);
        out.push({ k: 'rect', x: s * (hl - gw), z: 0, w: T, d: gd }, { k: 'rect', x: s * (hl - gw / 2), z: -gd / 2, w: gw, d: T }, { k: 'rect', x: s * (hl - gw / 2), z: gd / 2, w: gw, d: T });
        break;
      }
      case 'arc': out.push(half(side as 'l' | 'r', W * 0.45, s * (hl - L * 0.045))); break;
      case 'key': {
        const kw = L * 0.207;
        const kd = W * 0.327;
        out.push({ k: 'rect', x: s * (hl - kw), z: 0, w: T, d: kd }, { k: 'rect', x: s * (hl - kw / 2), z: -kd / 2, w: kw, d: T }, { k: 'rect', x: s * (hl - kw / 2), z: kd / 2, w: kw, d: T });
        break;
      }
      case 'hoop': out.push({ k: 'ring', x: s * (hl - L * 0.045), z: 0, r: 0.3, start: 0, len: Math.PI * 2 }); break;
      case 'six': out.push(half(side as 'l' | 'r', W * 0.375, s * hl)); break;
      case 'nine': out.push(half(side as 'l' | 'r', W * 0.52, s * hl)); break;
      case 'net': out.push({ k: 'net', x: side === 'r' ? hl : 0 }); break;
      case 'atk': out.push({ k: 'rect', x: side === 'l' ? -L / 6 : side === 'solo' ? L * 0.1 : L / 6, z: 0, w: T, d: W }); break;
    }
  }
  return out;
}
