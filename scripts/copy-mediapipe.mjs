// Copia o motor (wasm) do detector de rosto para public/mediapipe, de onde o navegador o baixa só ao trocar a foto.
// O modelo (face.tflite) fica versionado; o wasm (14 MB) vem do pacote e não entra no git.
import { cpSync, mkdirSync, existsSync } from 'node:fs';

const from = 'node_modules/@mediapipe/tasks-vision/wasm';
if (!existsSync(from)) process.exit(0);
mkdirSync('public/mediapipe', { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(`${from}/${f}`, `public/mediapipe/${f}`);
