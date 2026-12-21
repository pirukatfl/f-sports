'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import { initials } from '@/lib/initials';
import type { ClubMini } from '@/lib/types';
import { WithClub } from './ClubFlag';

type AvatarProps = {
  src: string | null;
  name: string;
  size?: 'sm' | 'lg';
  /** Padrão true: o nome já aparece ao lado, então o avatar é decorativo. */
  decorative?: boolean;
  /** Texto alternativo da foto, usado só quando não é decorativo (padrão: a foto do próprio usuário). */
  alt?: string;
  /** Quando informado (mesmo vazio), substitui a lista de classes padrão. */
  className?: string;
  /** Time do coração: o escudo aparece sobre a foto, no canto inferior direito. */
  club?: ClubMini | null;
};

export function Avatar({ club, ...props }: AvatarProps) {
  return (
    <WithClub club={club}>
      <AvatarBase {...props} />
    </WithClub>
  );
}

function AvatarBase({ src, name, size, decorative = true, alt, className }: Omit<AvatarProps, 'club'>) {
  // Guarda o src que falhou: um src novo (?v= novo) é tentado de novo.
  const [failed, setFailed] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const showImg = Boolean(src) && src !== failed;

  // Erro disparado antes da hidratação nunca chega ao onError do React.
  useEffect(() => {
    const img = imgRef.current;
    if (src && img && img.complete && img.naturalWidth === 0) setFailed(src);
  }, [src]);

  const cls = className ?? `avatar${size ? ` ${size}` : ''}`;

  if (showImg && src) {
    return (
      <img
        ref={imgRef}
        className={cls}
        src={src}
        referrerPolicy="no-referrer"
        onError={() => setFailed(src)}
        alt={decorative ? '' : (alt ?? 'Sua foto de perfil')}
        aria-hidden={decorative ? true : undefined}
      />
    );
  }
  return (
    <span
      className={cls ? `${cls} center` : 'center'}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `Sem foto: iniciais de ${name}` })}
    >
      {initials(name)}
    </span>
  );
}
