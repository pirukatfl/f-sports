// Processamento da bandeira do time no navegador: mantém a proporção (bandeira não é quadrada), limita o lado maior e
// preserva a transparência. Só este blob é enviado; o canvas descarta EXIF/GPS do arquivo original.
export const FLAG_MAX = 320;

export function fitSize(w: number, h: number, max = FLAG_MAX): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.9));
}

export async function toFlagBlob(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    // Safari não codifica WebP no canvas (devolve PNG): PNG também guarda a transparência.
    const webp = await encode(canvas, 'image/webp');
    if (webp && webp.type === 'image/webp') return webp;
    const png = await encode(canvas, 'image/png');
    if (png && png.type === 'image/png') return png;
    throw new Error('encode');
  } finally {
    URL.revokeObjectURL(url);
  }
}
