import { classify, tones, ExpressionTracker, type Detection } from "./detection";
import { FaceLandmarker, FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";
import { drawExpression, faceFrame, type Pt } from "./draw";
import { mouthWarp, naturalWarp } from "./natural";
import { usesFace, EXPRESSIONS, STYLES, type StyleId } from "./filters";
import { FRAG, VERT } from "./shader";

const MODELS = "https://storage.googleapis.com/mediapipe-models";
const FACE_MODEL = process.env.NEXT_PUBLIC_FACE_MODEL ?? `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`;
const SEG_MODEL = process.env.NEXT_PUBLIC_SEG_MODEL ?? `${MODELS}/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`;
const FIG = 768;
const SEG = 256;

export interface Settings {
  detectionColor?: number;
  expression: string; style: StyleId; intensity: number; gap: number; mirror: boolean; removeBg: boolean;
}
export type Source = HTMLVideoElement | HTMLImageElement;

// O MediaPipe envia avisos "INFO:" por console.error; aqui eles viram console.info.
const consoleError = console.error;
console.error = (...a: unknown[]) =>
  typeof a[0] === "string" && a[0].startsWith("INFO:") ? console.info(...a) : consoleError(...a);

async function withFallback<T>(make: (delegate: "GPU" | "CPU") => Promise<T>) {
  try { return await make("GPU"); } catch { return make("CPU"); }
}

export class Engine {
  private figure = document.createElement("canvas");
  private g = this.figure.getContext("2d")!;
  private segInput = document.createElement("canvas");
  private glCanvas = document.createElement("canvas");
  private gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private textures: WebGLTexture[] = [];
  private maskBytes = new Uint8Array(SEG * SEG);
  private points: Pt[] | null = null;
  private teethReady = false;
  private blink = 0;
  private jaw = 0;
  private centerX = 0.5;
  private raf = 0;
  private lastFrame = -1;
  private lastStamp = 0;
  private tick = 0;
  private lastExpression = "none";
  private changedAt = 0;
  private tracker = new ExpressionTracker();
  private tone = new Float32Array(3);
  private lastToneTime = 0;
  private detected: Detection | null = null;
  private hasFace = false;
  source: Source | null = null;

  private constructor(
    private stage: HTMLCanvasElement, public settings: Settings,
    private face: FaceLandmarker, private seg: ImageSegmenter,
    private onFace: (found: boolean) => void,
    private onDetection: (value: Detection | null) => void,
  ) {
    this.figure.width = this.figure.height = this.glCanvas.width = this.glCanvas.height = FIG;
    this.segInput.width = this.segInput.height = SEG;
    const gl = this.glCanvas.getContext("webgl2", { premultipliedAlpha: true });
    if (!gl) throw new Error("Este navegador não oferece WebGL2.");
    this.gl = gl;
    const prog = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, code); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    for (const n of ["img", "mask", "crop", "mirror", "time", "style", "count", "lens", "swirl", "tint", "tone", "deform", "regions", "offsets", "vertical", "teeth", "mouth", "seam", "rounded"]) this.u[n] = gl.getUniformLocation(prog, n);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (let i = 0; i < 3; i++) {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      this.textures.push(t);
    }
    gl.uniform1i(this.u.img, 0); gl.uniform1i(this.u.mask, 1);
    gl.uniform1i(this.u.teeth, 2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const teeth = new Image();
    teeth.onload = () => {
      if (gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE2);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, teeth);
      this.teethReady = true;
    };
    teeth.src = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sorriso.webp`;
  }

  static async create(stage: HTMLCanvasElement, settings: Settings, onFace: (found: boolean) => void, onDetection: (value: Detection | null) => void) {
    const files = await FilesetResolver.forVisionTasks(`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/wasm`);
    const [face, seg] = await Promise.all([
      withFallback((delegate) => FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate }, runningMode: "VIDEO", numFaces: 1, outputFaceBlendshapes: true,
      })),
      withFallback((delegate) => ImageSegmenter.createFromOptions(files, {
        baseOptions: { modelAssetPath: SEG_MODEL, delegate }, runningMode: "VIDEO", outputConfidenceMasks: true, outputCategoryMask: false,
      })),
    ]);
    const engine = new Engine(stage, settings, face, seg, onFace, onDetection);
    engine.raf = requestAnimationFrame(engine.loop);
    return engine;
  }

  private detect(value: Detection | null, now: number) {
    const next = this.tracker.update(value, now, this.source instanceof HTMLImageElement);
    if (next !== this.detected) this.onDetection(this.detected = next);
  }

  setSource(s: Source | null) {
    this.detect(null, 0);
    this.tone.fill(0);
    if (this.hasFace) this.onFace(this.hasFace = false);
    this.source = s; this.points = null; this.lastFrame = -1; this.tick = 0; this.maskBytes.fill(0);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.face.close(); this.seg.close();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const s = this.source;
    const isVideo = s instanceof HTMLVideoElement;
    const w = isVideo ? s.videoWidth : s?.naturalWidth ?? 0, h = isVideo ? s.videoHeight : s?.naturalHeight ?? 0;
    if (s && w && h) {
      const frame = isVideo ? s.currentTime : 0;
      // Foto: algumas passadas bastam para estabilizar a máscara e os pontos.
      if (isVideo ? frame !== this.lastFrame : this.tick < 8) {
        this.lastFrame = frame;
        this.analyse(s, now);
      }
      this.renderFigure(s, w, h, now / 1000);
    } else this.g.clearRect(0, 0, FIG, FIG);
    this.compose();
  };

  private analyse(s: Source, now: number) {
    const stamp = (this.lastStamp = Math.max(this.lastStamp + 1, now));
    if (this.tick++ % 2 === 0) {
      this.segInput.getContext("2d")!.drawImage(s, 0, 0, SEG, SEG);
      this.seg.segmentForVideo(this.segInput, stamp, (r) => {
        const m = r.confidenceMasks?.at(-1)?.getAsFloat32Array();
        if (m) for (let i = 0; i < this.maskBytes.length; i++) this.maskBytes[i] = this.maskBytes[i] * 0.35 + m[i] * 255 * 0.65;
      });
    }
    const r = this.face.detectForVideo(s, stamp);
    const found = r.faceLandmarks[0];
    if (!!found !== this.hasFace) this.onFace((this.hasFace = !!found));
    if (!found) { this.detect(null, now); this.points = null; return; }
    const old = this.points;
    this.points = found.map((p, i) => (old ? { x: old[i].x * 0.4 + p.x * 0.6, y: old[i].y * 0.4 + p.y * 0.6 } : { x: p.x, y: p.y }));
    const shape = (n: string) => r.faceBlendshapes[0]?.categories.find((c) => c.categoryName === n)?.score ?? 0;
    // A foto passa por oito leituras. Use só a última para não alternar faixas.
    if (s instanceof HTMLVideoElement || this.tick === 8) this.detect(classify(shape), now);
    this.blink = Math.min(shape("eyeBlinkLeft"), shape("eyeBlinkRight"));
    this.jaw = this.jaw * 0.5 + shape("jawOpen") * 0.5;
  }

  private updateTone(t: number) {
    const strength = this.settings.detectionColor;
    const elapsed = t - this.lastToneTime;
    this.lastToneTime = t;
    if (!strength || !this.detected) {
      this.tone.fill(0);
    } else {
      const target = tones[this.detected];
      // Transição independente da taxa de quadros.
      const blend = 1 - Math.exp(-elapsed / .18);
      for (let i = 0; i < 3; i++) {
        this.tone[i] += (target[i] * strength - this.tone[i]) * blend;
      }
    }
    this.gl.uniform3fv(this.u.tone, this.tone);
  }

  private renderFigure(s: Source, w: number, h: number, t: number) {
    const { gl, u, g, settings } = this;
    const exp = EXPRESSIONS.find((e) => e.id === settings.expression) ?? EXPRESSIONS[0];
    const style = settings.style;
    if (exp.id !== this.lastExpression) { this.lastExpression = exp.id; this.changedAt = t; }
    const k = Math.min(1, (t - this.changedAt) / 0.35);
    const pop = 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2; // entrada com leve "salto"

    // Recorte quadrado que acompanha o rosto na horizontal.
    const side = Math.min(w, h), cw = side / w, ch = side / h;
    const want = this.points ? this.points[1].x : 0.5;
    this.centerX += (want - this.centerX) * 0.08;
    const cx = Math.max(0, Math.min(1 - cw, this.centerX - cw / 2)), cy = (1 - ch) / 2;
    const pts = this.points?.map((p) => {
      const x = (p.x - cx) / cw;
      return { x: settings.mirror ? 1 - x : x, y: (p.y - cy) / ch };
    });

    const warp = usesFace(style) && pts
      ? naturalWarp(pts, exp.id, settings.intensity * k, this.blink, this.jaw, style === "intense")
      : undefined;
    gl.uniform1i(u.deform, warp ? 1 : 0);
    if (warp) {
      gl.uniform4fv(u.regions, warp.regions);
      gl.uniform2fv(u.offsets, warp.offsets);
      gl.uniform2fv(u.vertical, warp.vertical);
    }

    const mouth = style === "intense" && pts && warp && this.teethReady
      ? mouthWarp(pts, exp.id, settings.intensity * k, this.jaw)
      : undefined;
    if (mouth) {
      gl.uniform4fv(u.mouth, mouth.axis);
      gl.uniform2fv(u.seam, mouth.line);
      gl.uniform1i(u.rounded, mouth.round ? 1 : 0);
    } else gl.uniform4f(u.mouth, 0, 0, 0, 0);

    const lens = new Float32Array(16);
    let count = 0, swirl = 0;
    const add = (p: Pt, r: number, f: number) => lens.set([p.x, p.y, r, f], 4 * count++);
    if (pts && exp.warp) {
      const d = (a: number, b: number) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
      const mid = (a: number, b: number) => ({ x: (pts[a].x + pts[b].x) / 2, y: (pts[a].y + pts[b].y) / 2 });
      const fh = d(10, 152), a = (0.4 + settings.intensity) * k;
      if (exp.warp === "bighead") add(mid(10, 152), fh * 1.2, 0.68 * a);
      if (exp.warp === "alien") { add(pts[10], fh * 0.85, 0.6 * a); add(mid(0, 152), fh * 0.6, -0.9 * a); }
      if (exp.warp === "swirl") { add(pts[1], 0.001, 0); swirl = fh * 1.05; gl.uniform3f(u.swirl, swirl, a * (5 + Math.sin(t * 1.3)), 0); }
    }
    if (!swirl) gl.uniform3f(u.swirl, 0, 0, 0);

    gl.viewport(0, 0, FIG, FIG);
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, s);
    gl.activeTexture(gl.TEXTURE1);
    if (settings.removeBg) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SEG, SEG, 0, gl.RED, gl.UNSIGNED_BYTE, this.maskBytes);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));
    gl.uniform4f(u.crop, cx, cy, cw, ch);
    gl.uniform1f(u.mirror, settings.mirror ? 1 : 0); gl.uniform1f(u.time, t % 1000);
    gl.uniform1i(u.style, STYLES.find((x) => x.id === style)!.code);
    gl.uniform1i(u.count, count); gl.uniform4fv(u.lens, lens);
    const tint = exp.tint ?? [0, 0, 0], i = settings.intensity;
    gl.uniform3f(u.tint, tint[0] * i, tint[1] * i, tint[2] * i);
    this.updateTone(t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    g.clearRect(0, 0, FIG, FIG);
    g.drawImage(this.glCanvas, 0, 0);
    if (!pts || usesFace(style)) return;
    const px = pts.map((p) => ({ x: p.x * FIG, y: p.y * FIG }));
    if (style === "mesh") {
      g.strokeStyle = "rgba(70,240,255,.75)"; g.lineWidth = 1; g.beginPath();
      for (const e of FaceLandmarker.FACE_LANDMARKS_TESSELATION) { g.moveTo(px[e.start].x, px[e.start].y); g.lineTo(px[e.end].x, px[e.end].y); }
      g.stroke();
    }
    // O desenho nunca some por completo: 0,75–1,25 do tamanho base.
    if (exp.id !== "none") drawExpression(g, faceFrame(px, this.blink, this.jaw), exp, pop * (0.75 + 0.5 * i), t);
  }

  /** Quatro cópias em cruz, cabeças para fora, como na pirâmide holográfica. */
  private compose() {
    const c = this.stage, dpr = Math.min(devicePixelRatio || 1, 2);
    const W = Math.round(c.clientWidth * dpr), H = Math.round(c.clientHeight * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext("2d")!, D = Math.min(W, H), gap = D * this.settings.gap, s = (D - gap) / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) {
      g.setTransform(1, 0, 0, 1, W / 2, H / 2); g.rotate((i * Math.PI) / 2);
      g.drawImage(this.figure, -s / 2, -gap / 2 - s, s, s);
    }
  }
}
