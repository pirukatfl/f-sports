'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Figure3D } from '@/lib/scene/pitch3d';

export type Spot3D = Figure3D & { name: string; tag: string | null };

/** Campinho de leitura em 3D (FS-19). O campinho de CSS (`children`) continua na página, do servidor, e é ele que
 *  vale sem WebGL, com economia de dados ou antes de carregar; com a cena pronta ele só fica escondido (mantém o
 *  tamanho). Os nomes são HTML por cima da cena, então leitor de tela e seleção de texto seguem como antes. */
export function Pitch3D({ shape, two, spots, interactive, children }: { shape: string; two: boolean; spots: Spot3D[]; /** Campinho editável: as vagas de CSS (botões) ficam por cima e seguem os bonecos. */ interactive?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [places, setPlaces] = useState<{ left: number; top: number }[] | null>(null);
  const key = JSON.stringify([shape, two, spots]);

  useEffect(() => {
    const host = root.current;
    const el = canvas.current;
    if (!host || !el) return;
    let gone = false;
    let live: { dispose: () => void } | null = null;
    let sizes: ResizeObserver | null = null;
    const start = () =>
      import('@/lib/scene/pitch3d')
        .then(({ createPitch }) => {
          if (gone) return;
          const pitch = createPitch(el, { shape, two, figures: spots });
          live = pitch;
          pitch.onDraw(() => {
            setPlaces(pitch.labels());
            if (!interactive) return;
            // Cada vaga de CSS vai para o peito do boneco dela: toque e arraste funcionam como antes.
            const at = pitch.anchors();
            const box = host.getBoundingClientRect();
            host.querySelectorAll<HTMLElement>('.pitch .spot').forEach((spot, i) => {
              const parent = (spot.offsetParent as HTMLElement | null)?.getBoundingClientRect();
              if (!at[i] || !parent) return;
              spot.style.left = `${at[i].left + box.left - parent.left}px`;
              spot.style.top = `${at[i].top + box.top - parent.top}px`;
            });
          });
          sizes = new ResizeObserver(() => {
            const { width, height } = host.getBoundingClientRect();
            if (width && height) pitch.resize(width, height);
          });
          sizes.observe(host);
          host.dataset.live = '';
        })
        .catch(() => {}); // sem WebGL: fica o campinho de CSS
    // Só desenha quando a quadra aparece na tela, para não gastar com o que está fora dela.
    const seen = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        seen.disconnect();
        start();
      }
    });
    seen.observe(host);
    el.addEventListener('webglcontextlost', () => { delete host.dataset.live; setPlaces(null); });
    return () => {
      gone = true;
      seen.disconnect();
      sizes?.disconnect();
      live?.dispose();
      delete host.dataset.live;
      host.querySelectorAll<HTMLElement>('.pitch .spot').forEach((spot) => { spot.style.left = ''; spot.style.top = ''; });
      setPlaces(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className={interactive ? 'p3d edit' : 'p3d'} ref={root}>
      {children}
      <canvas ref={canvas} aria-hidden="true" />
      {places && !interactive && (
        <div className="p3d-names" aria-hidden="true">
          {spots.map((s, i) =>
            places[i] && !s.vacant ? (
              <span key={i} className={`p3d-name ${s.side}`} style={{ left: places[i].left, top: places[i].top }}>
                {s.tag && <b className="num">{s.tag}</b>}
                {s.name}
              </span>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}
