// Serve o runtime WASM do MediaPipe a partir do próprio app (sem CDN).
import { cp, mkdir } from "node:fs/promises";
const from = "node_modules/@mediapipe/tasks-vision/wasm";
await mkdir("public/wasm", { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_module_internal.js", "vision_wasm_module_internal.wasm"])
  await cp(`${from}/${f}`, `public/wasm/${f}`);
