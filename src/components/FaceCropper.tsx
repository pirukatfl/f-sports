'use client';

import { useEffect, useRef, useState } from 'react';
import { clampCrop, MIN_ZOOM_SIDE, zoomCrop, type Crop } from '@/lib/face-crop';

const VIEW = 256;

type Props = {
  img: HTMLImageElement;
  /** Recorte de partida (o automático, em torno do rosto). */
  initial: Crop;
  found: boolean;
  busy: boolean;
  onConfirm: (crop: Crop) => void;
  onCancel: () => void;
};

/** Ajuste do recorte: arraste para mover e use o controle para aproximar. O quadrado todo vira a foto do perfil. */
export function FaceCropper({ img, initial, found, busy, onConfirm, onCancel }: Props) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const [crop, setCrop] = useState<Crop>(initial);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const max = Math.min(w, h);

  useEffect(() => setCrop(initial), [initial]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, VIEW, VIEW);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, crop.sx, crop.sy, crop.s, crop.s, 0, 0, VIEW, VIEW);
  }, [img, crop]);

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop };
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d) return;
    const k = d.crop.s / e.currentTarget.getBoundingClientRect().width;
    setCrop(clampCrop({ ...d.crop, sx: d.crop.sx - (e.clientX - d.x) * k, sy: d.crop.sy - (e.clientY - d.y) * k }, w, h));
  }
  function up() {
    drag.current = null;
  }
  function nudge(dx: number, dy: number) {
    const step = crop.s * 0.05;
    setCrop(clampCrop({ ...crop, sx: crop.sx + dx * step, sy: crop.sy + dy * step }, w, h));
  }

  // Controle de 0 (foto inteira) a 100 (aproximado ao máximo).
  const zoom = Math.round(((max - crop.s) / (max - max * MIN_ZOOM_SIDE)) * 100);

  return (
    <div className="stack-xs" role="group" aria-label="Ajustar o recorte da foto">
      <span className="muted">
        {found ? 'Achamos o seu rosto. Se precisar, arraste a foto e aproxime.' : 'Não achamos um rosto. Arraste a foto até o rosto ficar no meio e aproxime.'}
      </span>
      <canvas
        ref={canvas}
        width={VIEW}
        height={VIEW}
        tabIndex={0}
        aria-label="Foto. Arraste ou use as setas para mover."
        style={{ width: VIEW, maxWidth: '100%', aspectRatio: '1', borderRadius: 'var(--r-xl)', touchAction: 'none', cursor: 'grab', background: '#fff' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={(e) => {
          const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!k) return;
          e.preventDefault();
          nudge(k[0], k[1]);
        }}
      />
      <label className="stack-xs">
        <span className="label">Aproximar</span>
        <input
          type="range"
          min={0}
          max={100}
          value={zoom}
          onChange={(e) => setCrop(zoomCrop(crop, max - (Number(e.target.value) / 100) * (max - max * MIN_ZOOM_SIDE), w, h))}
        />
      </label>
      <div className="row">
        <button type="button" className="btn btn-sm btn-primary" style={{ minHeight: 44 }} disabled={busy} onClick={() => onConfirm(crop)}>
          Usar este recorte
        </button>
        <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} disabled={busy} onClick={onCancel}>
          Escolher outra
        </button>
      </div>
    </div>
  );
}
