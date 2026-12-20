import { Avatar } from './Avatar';

// Coroa 16-bit do MVP (D-17): arte própria, desenhada célula a célula e emitida só como retângulos inteiros.
// o = contorno (tinta), g = ouro, s = ouro escuro, j = joia, . = vazio.
const PARTIDA = [
  '.......oo.......',
  '......oggo......',
  '.oo...oggo...oo.',
  'oggo..oggo..oggo',
  'ogggooggggoogggo',
  'oggggggggggggggo',
  'oggjjggjjggjjggo',
  'oggjjggjjggjjggo',
  'osssssssssssssso',
  'oooooooooooooooo',
];
// A do mês é maior (D-16): cinco pontas.
const MES = [
  '.........o.........',
  '.....o..ogo..o.....',
  '.o..ogo.ogo.ogo..o.',
  'ogo.ogo.ogo.ogo.ogo',
  'oggogggogggogggoggo',
  'ogggggggggggggggggo',
  'ogjjjgggjjjgggjjjgo',
  'ogjjjgggjjjgggjjjgo',
  'ossssssssssssssssso',
  'ooooooooooooooooooo',
];
const ROLE: Record<string, string> = { o: 'ink', g: 'gold', s: 'shade', j: 'jewel' };

/** Cada linha vira corridas da mesma cor: um retângulo por corrida. */
function rects(art: string[]) {
  return art.flatMap((row, y) =>
    [...row.matchAll(/(.)\1*/g)].flatMap((m) => {
      const role = ROLE[m[1]];
      return role ? [{ x: m.index, y, w: m[0].length, role }] : [];
    }),
  );
}
/** Texto da coroa pequena para leitor de tela (campinho, banco, elenco, ficha). */
export const CROWN_LABEL = 'MVP da partida';

const ART = { partida: { art: PARTIDA, rects: rects(PARTIDA) }, mes: { art: MES, rects: rects(MES) } };

/** Sem `label` é só enfeite (aria-hidden); com `label`, o leitor de tela lê o texto (onde a coroa é a única pista). */
export function Crown({ kind, label }: { kind: 'partida' | 'mes'; label?: string }) {
  const { art, rects: rs } = ART[kind];
  return (
    <svg
      className={`crown ${kind}`}
      viewBox={`0 0 ${art[0].length} ${art.length}`}
      shapeRendering="crispEdges"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      focusable="false"
    >
      {rs.map((r) => (
        <rect key={`${r.x}-${r.y}`} className={r.role} x={r.x} y={r.y} width={r.w} height={1} />
      ))}
    </svg>
  );
}

/** Foto com a coroa em cima, caída para a direita. Sem `size` é o avatar padrão (28px) da lista e da ficha. */
export function Crowned({
  src,
  name,
  size,
  kind,
  label,
}: {
  src: string | null;
  name: string;
  size?: 'sm' | 'lg';
  kind: 'partida' | 'mes';
  label?: string;
}) {
  return (
    <span className={`crowned ${size ?? 'md'} ${kind}`}>
      <Avatar src={src} name={name} size={size} />
      <Crown kind={kind} label={label} />
    </span>
  );
}
