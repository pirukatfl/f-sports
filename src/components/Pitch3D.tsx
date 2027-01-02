'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Figure3D } from '@/lib/scene/pitch3d';

export type Spot3D = Figure3D & { name: string; tag: string | null };

/** Campinho de leitura em 3D (FS-19). O campinho de CSS (`children`) continua na página, do servidor, e é ele que
 *  vale sem WebGL, com economia de dados ou antes de carregar; com a cena pronta ele só fica escondido (mantém o
 *  tamanho). Os nomes são HTML por cima da cena, então leitor de tela e seleção de texto seguem como antes. */
export function Pitch3D({ shape, two, spots, interactive, bench, children }: { shape: string; two: boolean; spots: Spot3D[]; /** Banco de reservas: um piso com os bonecos em grade, no lugar da quadra. */ bench?: boolean; /** Campinho editável: as vagas de CSS (botões) ficam por cima e seguem os bonecos. */ interactive?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [places, setPlaces] = useState<{ left: number; top: number }[] | null>(null);
  const key = JSON.stringify([shape, two, spots]);

  useEffect(() => {
    const host = root.current;
    const el = canvas.current;
    if (!host || !el || spots.length === 0) return;
    let gone = false;
    let live: { dispose: () => void } | null = null;
    let sizes: ResizeObserver | null = null;
    const start = () =>
      import('@/lib/scene/pitch3d')
        .then(({ createPitch }) => {
          if (gone) return;
          let figures = spots;
          let plain: { length: number; width: number } | undefined;
          if (bench) {
            // Uma figura por ~88 px de largura (coluna estreita do lado do campinho = uma só) e ~132 px de altura por fileira.
            const box = host.getBoundingClientRect();
            const cols = Math.max(1, Math.min(spots.length, Math.floor(box.width / 88)));
            const rows = Math.ceil(spots.length / cols);
            figures = spots.map((s, i) => ({ ...s, x: (((Math.floor(i / cols) + 0.5) / rows) * 100), y: (((i % cols) + 0.5) / cols) * 100 }));
            plain = { length: rows * 3.8, width: cols * 2.8 };
            host.style.minHeight = `${rows * 132 + 16}px`;
          }
          const pitch = createPitch(el, { shape, two, figures, plain });
          live = pitch;
          pitch.onDraw(() => {
            setPlaces(pitch.labels());
            if (!interactive) return;
            // Cada vaga de CSS vai para o peito do boneco dela: toque e arraste funcionam como antes.
            const at = pitch.anchors();
            const box = host.getBoundingClientRect();
            host.querySelectorAll<HTMLElement>(bench ? '.bench .spot' : '.pitch .spot').forEach((spot, i) => {
              if (!at[i]) return;
              if (bench) {
                // No banco as vagas seguem no fluxo (a altura do banco não muda): só se deslocam até o boneco.
                spot.style.translate = '0px 0px';
                const r = spot.getBoundingClientRect();
                spot.style.setProperty('--foot', `${at[i].foot}px`);
                spot.style.translate = `${at[i].left + box.left - (r.left + r.width / 2)}px ${at[i].top + box.top - (r.top + r.height / 2)}px`;
                return;
              }
              const parent = (spot.offsetParent as HTMLElement | null)?.getBoundingClientRect();
              if (!parent) return;
              spot.style.setProperty('--foot', `${at[i].foot}px`);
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
      host.style.minHeight = '';
      host.querySelectorAll<HTMLElement>('.pitch .spot, .bench .spot').forEach((spot) => { spot.style.left = ''; spot.style.top = ''; spot.style.translate = ''; });
      setPlaces(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className={`p3d${interactive ? ' edit' : ''}${bench ? ' bench-3d' : ''}`} ref={root}>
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

/** Vaga 3D de quem está no banco: foto, nome e a etiqueta (número ou pontuação). `side` = cor da camisa. */
export function benchSpot(p: { id: string; name: string; photo: string | null; crown?: boolean; tag?: string | null; side?: Spot3D['side'] }): Spot3D {
  return {
    x: 0, y: 0, side: p.side ?? 'solo', vacant: false, photo: p.photo, crown: Boolean(p.crown),
    seed: [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0), name: p.name.split(' ')[0], tag: p.tag ?? null,
  };
}
