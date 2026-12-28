// Copia el motor WASM de MediaPipe a public/, para que la captura no dependa de internet.
import { cpSync, mkdirSync } from 'node:fs';

const origen = 'node_modules/@mediapipe/tasks-vision/wasm';
const destino = 'public/mediapipe/wasm';
mkdirSync(destino, { recursive: true });
for (const archivo of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  cpSync(`${origen}/${archivo}`, `${destino}/${archivo}`);
}
