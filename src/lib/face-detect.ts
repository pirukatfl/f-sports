'use client';

import { pickFace, type FaceBox } from '@/lib/face-crop';

type Detector = { close?: () => void; detect: (img: HTMLImageElement) => { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number } }[] } };
let loading: Promise<Detector> | null = null;

/** Carrega o detector só na primeira vez (o motor pesa uns 14 MB e fica em /mediapipe, no nosso próprio servidor).
 *  A foto nunca sai do aparelho. */
function load(): Promise<Detector> {
  loading ??= import('@mediapipe/tasks-vision').then(async ({ FaceDetector, FilesetResolver }) => {
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe');
    return FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: '/mediapipe/face.tflite' },
      runningMode: 'IMAGE',
      minDetectionConfidence: 0.5,
    }) as unknown as Detector;
  });
  // Falhou (sem rede, navegador antigo): deixa tentar de novo na próxima foto.
  loading.catch(() => {
    loading = null;
  });
  return loading;
}

/** Acha o rosto principal da foto. Qualquer falha devolve null e o recorte cai no centro, com ajuste manual.
 *  Fecha o detector ao terminar: no celular, cada tarefa do MediaPipe segura um contexto WebGL e memória, e a prévia 3D precisa do dela. */
export async function detectFace(img: HTMLImageElement): Promise<FaceBox | null> {
  let d: Detector | null = null;
  try {
    d = await load();
    const faces = d.detect(img).detections.flatMap((x) =>
      x.boundingBox ? [{ x: x.boundingBox.originX, y: x.boundingBox.originY, w: x.boundingBox.width, h: x.boundingBox.height }] : [],
    );
    return pickFace(faces);
  } catch {
    return null;
  } finally {
    d?.close?.();
    loading = null;
  }
}
