import { CONFETTI } from '@/lib/mvp';

/**
 * Confetes do MVP (D-18), só CSS. Duas camadas da mesma tabela fixa (servidor e navegador desenham igual):
 * "fall" cobre o cartão e só existe com movimento; "rest" são as peças que ficam paradas em volta da foto, sempre
 * visíveis (também com movimento reduzido). `later` adia a queda para depois da do cartão anterior (uma rajada por vez).
 * Cada peça só recebe números por variável CSS; o movimento e as cores moram em globals.css.
 */
export function Confetti({ layer, later }: { layer: 'fall' | 'rest'; later?: boolean }) {
  const pieces = CONFETTI.filter((p) => p.rest === (layer === 'rest'));
  return (
    <span className={`confetti${later ? ' later' : ''}`} aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className={`piece ${layer} c-${p.color}`}
          style={{ '--i': i, '--x': `${p.x}%`, '--y': `${p.y}%`, '--dx': `${p.dx}px`, '--spin': `${p.spin}deg` } as React.CSSProperties}
        />
      ))}
    </span>
  );
}
