// Preparo de foto e vídeo no navegador (fase 10). Nada de DOM no topo do módulo.
import { PHOTO_SIDE, THUMB_SIDE, fitWithin } from './media';

export type Prepared = { main: Blob; thumb: Blob | null; width: number; height: number; seconds: number | null };

function toJpeg(source: CanvasImageSource, w: number, h: number, quality: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b && b.type === 'image/jpeg' ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', quality),
  );
}

/** Reduz e recodifica em JPEG. O canvas descarta EXIF e localização do arquivo original. */
export async function preparePhoto(file: File): Promise<Prepared> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const full = fitWithin(img.naturalWidth, img.naturalHeight, PHOTO_SIDE);
    const small = fitWithin(img.naturalWidth, img.naturalHeight, THUMB_SIDE);
    const main = await toJpeg(img, full.w, full.h, 0.85);
    const thumb = await toJpeg(img, small.w, small.h, 0.75);
    return { main, thumb, width: full.w, height: full.h, seconds: null };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function once(el: HTMLVideoElement, event: string, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    el.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
    el.addEventListener('error', () => { clearTimeout(timer); reject(new Error('video')); }, { once: true });
  });
}

/** Lê tamanho e duração; a miniatura é o quadro do primeiro segundo e, se falhar, o vídeo vai sem ela. */
export async function prepareVideo(file: File): Promise<Prepared> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const loaded = once(video, 'loadedmetadata', 10_000);
    video.src = url;
    await loaded;
    const { videoWidth: width, videoHeight: height, duration: seconds } = video;
    if (!width || !height || !Number.isFinite(seconds)) throw new Error('metadata');

    let thumb: Blob | null = null;
    try {
      const seeked = once(video, 'seeked', 5_000);
      video.currentTime = Math.min(1, seconds / 2);
      await seeked;
      const small = fitWithin(width, height, THUMB_SIDE);
      thumb = await toJpeg(video, small.w, small.h, 0.75);
    } catch {
      thumb = null;
    }
    return { main: file, thumb, width, height, seconds: Math.round(seconds * 10) / 10 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * PUT num endereço de envio assinado, com progresso. O corpo é o mesmo de uploadToSignedUrl do storage-js
 * (FormData com cacheControl e o arquivo no campo sem nome).
 */
export function putWithProgress(url: string, blob: Blob, onProgress: (fraction: number) => void): Promise<void> {
  const body = new FormData();
  body.append('cacheControl', '3600');
  body.append('', blob);
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('apikey', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('upload'));
    xhr.send(body);
  });
}
