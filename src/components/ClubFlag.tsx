import type { Pattern } from '@/lib/clubs';
import type { ClubMini } from '@/lib/types';

type Props = { pattern: Pattern; colors: string[]; name?: string; size?: 'sm' | 'lg'; crest?: string | null };

/** Bandeira do time do coração: arte própria feita de padrão + cores (não é o escudo oficial). */
/* eslint-disable @next/next/no-img-element */
export function ClubFlag({ pattern, colors, name, size, crest }: Props) {
  // Com escudo, ele ocupa o lugar da bandeira de cores.
  if (crest) return <img className={`crest${size ? ` ${size}` : ''}`} src={crest} alt={name ? `Escudo do ${name}` : ''} aria-hidden={name ? undefined : true} loading="lazy" />;
  const c = colors.length > 0 ? colors : ['#5A6472'];
  const n = c.length;
  const w = 30;
  const h = 20;
  let shapes: React.ReactNode;
  if (pattern === 'vertical') {
    shapes = c.map((col, i) => <rect key={i} x={(w / n) * i} y={0} width={w / n + 0.5} height={h} fill={col} />);
  } else if (pattern === 'horizontal') {
    shapes = c.map((col, i) => <rect key={i} x={0} y={(h / n) * i} width={w} height={h / n + 0.5} fill={col} />);
  } else if (pattern === 'half') {
    shapes = (
      <>
        <rect x={0} y={0} width={w / 2} height={h} fill={c[0]} />
        <rect x={w / 2} y={0} width={w / 2} height={h} fill={c[1] ?? c[0]} />
      </>
    );
  } else if (pattern === 'diagonal') {
    shapes = (
      <>
        <rect width={w} height={h} fill={c[1] ?? c[0]} />
        <polygon points={`0,0 ${w * 0.5},0 ${w},${h} ${w * 0.5},${h}`} fill={c[0]} opacity={1} />
        {c[2] && <polygon points={`${w * 0.5},0 ${w * 0.7},0 ${w},${h} ${w * 0.8},${h}`} fill={c[2]} />}
      </>
    );
  } else {
    shapes = <rect width={w} height={h} fill={c[0]} />;
  }
  return (
    <svg
      className={`flag${size ? ` ${size}` : ''}`}
      viewBox={`0 0 ${w} ${h}`}
      {...(name ? { role: 'img', 'aria-label': `Bandeira do ${name}` } : { 'aria-hidden': true })}
    >
      {shapes}
    </svg>
  );
}

/** Escudo pequeno ao lado da foto do jogador; nada quando a pessoa não escolheu time. */
export function ClubMark({ club }: { club?: ClubMini | null }) {
  if (!club) return null;
  return <ClubFlag size="sm" pattern={club.pattern} colors={club.colors} crest={club.crest_url} name={club.name} />;
}

/** Foto com o escudo do time por cima, no canto inferior direito. Sem time, devolve a foto como está. */
export function WithClub({ club, children }: { club?: ClubMini | null; children: React.ReactNode }) {
  if (!club) return <>{children}</>;
  return (
    <span className="avatar-club">
      {children}
      <ClubMark club={club} />
    </span>
  );
}
