// Desenhos de quadra (sports.shape). Fonte única: o parser, sportConfig, os formulários do admin e o Pitch leem daqui.
// Sem imports de runtime: carregado direto pelo Node nos testes. Cores e traços ficam no CSS (`.pitch.<desenho>`).

export const SHAPES = [
  { key: 'quadra', label: 'Quadra de futsal' },
  { key: 'campo', label: 'Campo de futebol' },
  { key: 'society', label: 'Campo society' },
  { key: 'volei', label: 'Quadra de vôlei' },
  { key: 'areia', label: 'Quadra de areia (vôlei)' },
  { key: 'basquete', label: 'Quadra de basquete' },
  { key: 'handebol', label: 'Quadra de handebol' },
  { key: 'futebol_areia', label: 'Campo de areia (futebol)' },
] as const;

/** Desenho do campinho (sports.shape). */
export type PitchShape = (typeof SHAPES)[number]['key'];

/** Desenho de quem não escolheu ou de um valor que o app não conhece: a quadra de futsal. */
export const DEFAULT_SHAPE: PitchShape = 'quadra';

// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const KEYS: ReadonlyMap<string, PitchShape> = new Map(SHAPES.map((s) => [s.key, s.key]));

/** Desenho do campinho ou null. */
export function parseShape(v: unknown): PitchShape | null {
  return typeof v === 'string' ? (KEYS.get(v) ?? null) : null;
}

/** Desenho para mostrar: um valor desconhecido (banco mais novo que o app) vira a quadra, em vez de quebrar a página. */
export function shapeOf(v: unknown): PitchShape {
  return parseShape(v) ?? DEFAULT_SHAPE;
}

/** Nome do desenho no /admin ("Quadra de futsal"). */
export function shapeLabel(v: unknown): string {
  const shape = shapeOf(v);
  return SHAPES.find((s) => s.key === shape)?.label ?? '';
}

/** Esportes de rede: com um time o campinho é a metade dele e a rede fica na borda direita; com dois, no meio. */
const NET: ReadonlySet<PitchShape> = new Set<PitchShape>(['volei', 'areia']);

export function hasNet(shape: PitchShape): boolean {
  return NET.has(shape);
}

// Marcações de cada desenho: uma classe por traço (`.pitch .line.<classe>`), desenhadas só com CSS.
const MARKS: ReadonlyMap<PitchShape, string[]> = new Map<PitchShape, string[]>([
  ['quadra', ['mid', 'circle', 'box l', 'box r']],
  ['campo', ['mid', 'circle', 'box l', 'box r', 'goal l', 'goal r']],
  ['society', ['mid', 'circle', 'box l', 'box r']],
  ['basquete', ['mid', 'circle', 'arc l', 'arc r', 'key l', 'key r', 'hoop l', 'hoop r']],
  ['handebol', ['mid', 'nine l', 'nine r', 'six l', 'six r', 'goal l', 'goal r']],
  ['futebol_areia', ['mid', 'goal l', 'goal r']],
]);

/**
 * Traços do desenho. `two` = dois times no campinho (sorteio): nos esportes de rede a rede vai para o meio e a linha de
 * ataque aparece nos dois lados; com um time só, a rede fica na borda direita e há uma linha de ataque.
 */
export function courtMarks(shape: PitchShape, two: boolean): string[] {
  if (shape === 'volei') return two ? ['net', 'atk l', 'atk r'] : ['net r', 'atk r solo'];
  if (shape === 'areia') return two ? ['net'] : ['net r'];
  return MARKS.get(shape) ?? [];
}

/** Esportes de futebol (quadra, campo, society, areia de futebol): só neles há clássico e "campinho". */
export function isFootball(shape: unknown): boolean {
  const k = shapeOf(shape);
  return k === 'quadra' || k === 'campo' || k === 'society' || k === 'futebol_areia';
}
