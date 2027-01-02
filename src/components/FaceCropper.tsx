'use client';

import { useEffect, useRef, useState } from 'react';
import { BACKGROUNDS, paint, type Look } from '@/lib/avatar-image';
import { removeBackground } from '@/lib/bg-remove';
import { clampCrop, MIN_ZOOM_SIDE, zoomCrop, type Crop, type FaceBox } from '@/lib/face-crop';

const VIEW = 256;

/** Guias só da tela de ajuste (não vão para a foto): borda do quadrado, círculo de como aparece nas listas e cruz no centro. */
function guides(ctx: CanvasRenderingContext2D) {
  const c = VIEW / 2;
  const draw = (color: string, width: number, fn: () => void) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    fn();
    ctx.stroke();
  };
  // Cada traço vai em branco por cima de um escuro, para aparecer em qualquer fundo.
  for (const [color, width] of [['rgba(15,23,42,0.85)', 4], ['#ffffff', 2]] as const) {
    draw(color, width, () => ctx.rect(1, 1, VIEW - 2, VIEW - 2));
    draw(color, width === 4 ? 3 : 1.5, () => ctx.arc(c, c, c - 6, 0, Math.PI * 2));
    draw(color, width === 4 ? 3 : 1.5, () => {
      ctx.moveTo(c - 10, c);
      ctx.lineTo(c + 10, c);
      ctx.moveTo(c, c - 10);
      ctx.lineTo(c, c + 10);
    });
  }
}

type Props = {
  img: HTMLImageElement;
  /** Recorte de partida (o automático, em torno do rosto). */
  initial: Crop;
  face: FaceBox | null;
  busy: boolean;
  onConfirm: (crop: Crop, look: Look) => void;
  onCancel: () => void;
};

/** Ajuste do recorte: arraste para qualquer lado, aproxime ou afaste, e escolha deixar o fundo liso. */
export function FaceCropper({ img, initial, face, busy, onConfirm, onCancel }: Props) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const [crop, setCrop] = useState<Crop>(initial);
  const [noBg, setNoBg] = useState(false);
  const [bg, setBg] = useState<string>(BACKGROUNDS[0]);
  const [cutout, setCutout] = useState<HTMLCanvasElement | null>(null);
  const [cutting, setCutting] = useState(false);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const small = Math.min(w, h) * MIN_ZOOM_SIDE;
  const big = Math.max(w, h);
  const look: Look = { bg, cutout: noBg ? cutout : null };

  useEffect(() => setCrop(initial), [initial]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    paint(ctx, VIEW, img, crop, look);
    guides(ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, crop, bg, noBg, cutout]);

  async function toggleBg(on: boolean) {
    setNoBg(on);
    setFailed(false);
    if (!on || cutout) return;
    setCutting(true);
    const c = await removeBackground(img, face);
    setCutting(false);
    if (c) setCutout(c);
    else {
      setNoBg(false);
      setFailed(true);
    }
  }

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

  // Controle de 0 (foto toda) a 100 (bem de perto): o lado do recorte vai de `big` a `small`.
  const zoom = Math.round(((big - crop.s) / (big - small)) * 100);

  return (
    <div className="stack-xs" role="group" aria-label="Ajustar o recorte da foto">
      <span className="muted">
        {face ? 'Achamos o seu rosto. Arraste a foto para qualquer lado e aproxime, se precisar. O rosto deve ficar dentro do círculo, perto da cruz.' : 'Não achamos um rosto. Arraste a foto até o rosto ficar no meio e aproxime.'}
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
          onChange={(e) => setCrop(zoomCrop(crop, big - (Number(e.target.value) / 100) * (big - small), w, h))}
        />
      </label>
      <label className="row" style={{ gap: 8, minHeight: 44, alignItems: 'center' }}>
        <input type="checkbox" checked={noBg} disabled={cutting} onChange={(e) => void toggleBg(e.target.checked)} />
        <span>{cutting ? 'Tirando o fundo…' : 'Tirar o fundo da foto'}</span>
      </label>
      {failed && <span className="muted">Não deu para tirar o fundo dessa foto. Siga com o recorte ou escolha outra.</span>}
      <div className="row" role="group" aria-label="Cor do fundo" style={{ gap: 8 }}>
        <span className="label">Fundo</span>
        {BACKGROUNDS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Fundo ${c}`}
            aria-pressed={bg === c}
            onClick={() => setBg(c)}
            style={{ width: 32, height: 32, borderRadius: '50%', background: c, border: bg === c ? '3px solid var(--primary)' : '1px solid var(--outline)' }}
          />
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn btn-sm btn-primary" style={{ minHeight: 44 }} disabled={busy || cutting} onClick={() => onConfirm(crop, look)}>
          Usar este recorte
        </button>
        <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} disabled={busy || cutting} onClick={onCancel}>
          Escolher outra
        </button>
      </div>
    </div>
  );
}
