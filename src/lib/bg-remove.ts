'use client';

import type { FaceBox } from '@/lib/face-crop';

type Mask = { width: number; height: number; getAsFloat32Array: () => Float32Array };
type Segmenter = { close?: () => void; segment: (img: HTMLCanvasElement) => { confidenceMasks?: Mask[]; close?: () => void } };
let loading: Promise<Segmenter> | null = null;

/** Maior lado da foto que vai para o recorte de fundo. O modelo trabalha em 256 px; acima disso só pesa. */
const WORK = 1024;

function load(): Promise<Segmenter> {
  loading ??= import('@mediapipe/tasks-vision').then(async ({ ImageSegmenter, FilesetResolver }) => {
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe');
    return ImageSegmenter.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: '/mediapipe/selfie.tflite' },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    }) as unknown as Segmenter;
  });
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, (v - 0.35) / 0.3));
  return t * t * (3 - 2 * t);
};

/** Tira o fundo: devolve a foto (até 1024 px) com a pessoa opaca e o resto transparente, ou null se não deu.
 *  `face` (ou o centro da foto) diz qual região é a pessoa, porque a máscara do modelo não traz a ordem das classes. */
export async function removeBackground(img: HTMLImageElement, face: FaceBox | null): Promise<HTMLCanvasElement | null> {
  let seg: Segmenter | null = null;
  try {
    seg = await load();
    const k = Math.min(1, WORK / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    const result = seg.segment(canvas);
    const mask = result.confidenceMasks?.[0];
    if (!mask) return null;
    const conf = mask.getAsFloat32Array();
    result.close?.();

    const ax = Math.min(mask.width - 1, Math.max(0, Math.round(((face ? face.x + face.w / 2 : img.naturalWidth / 2) * k * mask.width) / w)));
    const ay = Math.min(mask.height - 1, Math.max(0, Math.round(((face ? face.y + face.h / 2 : img.naturalHeight / 2) * k * mask.height) / h)));
    const invert = conf[ay * mask.width + ax] < 0.5;

    const px = ctx.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const my = Math.min(mask.height - 1, Math.floor((y * mask.height) / h));
      for (let x = 0; x < w; x++) {
        const mx = Math.min(mask.width - 1, Math.floor((x * mask.width) / w));
        const v = conf[my * mask.width + mx];
        px.data[(y * w + x) * 4 + 3] = Math.round(255 * smooth(invert ? 1 - v : v));
      }
    }
    ctx.putImageData(px, 0, 0);
    return canvas;
  } catch {
    return null;
  } finally {
    // Libera o contexto WebGL e a memória do modelo: a prévia 3D do boneco precisa do contexto dela.
    seg?.close?.();
    loading = null;
  }
}
