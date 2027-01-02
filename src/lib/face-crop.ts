// Conta do recorte da foto de perfil em torno do rosto. Sem imports e sem DOM: os testes carregam no Node.

/** Quadrado de recorte na foto original, em pixels: canto (sx, sy) e lado s. */
export type Crop = { sx: number; sy: number; s: number };
/** Caixa do rosto achada pelo detector, em pixels da foto original. */
export type FaceBox = { x: number; y: number; w: number; h: number };

/** Quantas vezes o lado do rosto cabe no recorte. Deixa testa, queixo e um pouco de cabelo, como a cabeça do boneco pede. */
export const FACE_MARGIN = 2.1;
/** O detector enquadra do supercílio ao queixo: sobe o centro um pouco para entrar a testa. */
const LIFT = 0.08;
/** Menor recorte permitido, como fração do lado menor da foto (zoom máximo 6x). */
export const MIN_ZOOM_SIDE = 1 / 6;

export function centerCrop(w: number, h: number): Crop {
  const s = Math.min(w, h);
  return { sx: Math.floor((w - s) / 2), sy: Math.floor((h - s) / 2), s };
}

/** Recorte que cabe inteiro dentro da foto: lado entre o mínimo e o lado menor, canto sem sair das bordas. */
export function fitCrop(c: Crop, w: number, h: number): Crop {
  const max = Math.min(w, h);
  const s = Math.min(max, Math.max(max * MIN_ZOOM_SIDE, c.s));
  return {
    s,
    sx: Math.round(Math.min(w - s, Math.max(0, c.sx))),
    sy: Math.round(Math.min(h - s, Math.max(0, c.sy))),
  };
}

/** Recorte do ajuste manual. Pode passar da borda da foto (o que sobra vira fundo liso), então em foto em pé dá para
 *  arrastar para os lados mesmo com o recorte da largura toda. O centro do recorte fica sempre dentro da foto, e o lado
 *  vai do mínimo até o lado maior (zoom para fora mostra a foto inteira). */
export function clampCrop(c: Crop, w: number, h: number): Crop {
  const min = Math.min(w, h) * MIN_ZOOM_SIDE;
  const s = Math.min(Math.max(w, h), Math.max(min, c.s));
  const cx = Math.min(w, Math.max(0, c.sx + c.s / 2));
  const cy = Math.min(h, Math.max(0, c.sy + c.s / 2));
  return { s, sx: Math.round(cx - s / 2), sy: Math.round(cy - s / 2) };
}

/** Recorte quadrado em torno do rosto. Sem rosto, o centro da foto. */
export function cropAroundFace(w: number, h: number, face: FaceBox | null): Crop {
  if (!face || face.w <= 0 || face.h <= 0) return centerCrop(w, h);
  const side = Math.max(face.w, face.h) * FACE_MARGIN;
  const cx = face.x + face.w / 2;
  const cy = face.y + face.h / 2 - face.h * LIFT;
  return fitCrop({ sx: cx - side / 2, sy: cy - side / 2, s: side }, w, h);
}

/** Escolhe o rosto mais provável: o maior (quem tira a foto de perfil costuma estar na frente). */
export function pickFace(faces: FaceBox[]): FaceBox | null {
  let best: FaceBox | null = null;
  for (const f of faces) if (!best || f.w * f.h > best.w * best.h) best = f;
  return best;
}

/** Zoom: troca o lado mantendo o centro onde estava. */
export function zoomCrop(c: Crop, s: number, w: number, h: number): Crop {
  const cx = c.sx + c.s / 2;
  const cy = c.sy + c.s / 2;
  return clampCrop({ sx: cx - s / 2, sy: cy - s / 2, s }, w, h);
}
