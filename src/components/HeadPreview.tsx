'use client';

import { useEffect, useRef } from 'react';

/** Prévia do boneco com a foto no rosto (FS-19): mostra, antes de enviar, como a foto fica na cabeça dele.
 *  Sem WebGL a prévia some e fica só o aviso do texto. */
export function HeadPreview({ photo }: { photo: string | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<{ setPhoto: (url: string | null) => Promise<void>; dispose: () => void } | null>(null);
  const latest = useRef(photo);
  latest.current = photo;

  useEffect(() => {
    const host = wrap.current;
    const el = canvas.current;
    if (!host || !el) return;
    let gone = false;
    import('@/lib/scene/pitch3d')
      .then(({ createPreview }) => {
        if (gone) return;
        const p = createPreview(el);
        scene.current = p;
        const { width, height } = host.getBoundingClientRect();
        p.resize(width, height);
        void p.setPhoto(latest.current);
        host.dataset.live = '';
      })
      .catch(() => {});
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    void scene.current?.setPhoto(photo);
  }, [photo]);

  return (
    <div className="head-preview" ref={wrap} role="img" aria-label="Prévia: como sua foto aparece na cabeça do seu boneco no campinho">
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
