// Regras e processamento da foto de perfil. Sem imports e sem acesso a DOM no
// topo do módulo: os testes carregam este arquivo no Node.

export const AVATAR_SIZE = 256;
export const MAX_BYTES = 5 * 1024 * 1024;
export const ACCEPTED: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
// Nome fixo do objeto em avatars/<user_id>/ (D-04), usado no cliente e no servidor.
export const AVATAR_FILE = 'avatar.webp';

export type FileProblem = 'tipo' | 'tamanho' | null;

export function checkFile(f: { type: string; size: number }): FileProblem {
  if (!ACCEPTED.includes(f.type)) return 'tipo';
  if (f.size > MAX_BYTES) return 'tamanho';
  return null;
}

export function centerSquare(w: number, h: number): { sx: number; sy: number; s: number } {
  const s = Math.min(w, h);
  return { sx: Math.floor((w - s) / 2), sy: Math.floor((h - s) / 2), s };
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.85));
}

// Decodifica o arquivo escolhido. Quem chama devolve a URL com `URL.revokeObjectURL(img.src)`.
export async function loadImage(file: File): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(img.src);
    throw e;
  }
  return img;
}

// Recorta o quadrado pedido (sem ele, o centro), reduz para 256×256 e recodifica. Só este blob é enviado:
// o canvas descarta EXIF/GPS do arquivo original. Safari não codifica WebP no
// canvas (devolve PNG), então cai para JPEG.
export async function toAvatarBlob(img: HTMLImageElement, crop?: { sx: number; sy: number; s: number }): Promise<Blob> {
  const { sx, sy, s } = crop ?? centerSquare(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, s, s, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

  const webp = await encode(canvas, 'image/webp');
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await encode(canvas, 'image/jpeg');
  if (jpeg && jpeg.type === 'image/jpeg') return jpeg;
  throw new Error('encode');
}
