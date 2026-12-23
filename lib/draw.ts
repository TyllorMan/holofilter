import type { Expression, Extra, Eyes, Mouth } from "./filters";

export type Pt = { x: number; y: number };
type Ctx = CanvasRenderingContext2D;
const INK = "#14101c";
const TAU = Math.PI * 2;

/** Pontos já em pixels do canvas e na ordem em que aparecem na tela. */
export interface FaceFrame {
  origin: Pt; angle: number; unit: number;
  local: (index: number) => Pt;
  /** true quando o "olho esquerdo da tela" usa os índices 362..; ou seja, imagem espelhada. */
  flipped: boolean;
  blink: number; jaw: number;
}

export function faceFrame(pts: Pt[], blink: number, jaw: number): FaceFrame {
  const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  let l = mid(pts[33], pts[133]), r = mid(pts[362], pts[263]);
  const flipped = l.x > r.x;
  if (flipped) [l, r] = [r, l];
  const origin = mid(l, r);
  const angle = Math.atan2(r.y - l.y, r.x - l.x);
  // A altura do rosto evita que o desenho encolha quando a pessoa vira de lado.
  const unit = Math.max(Math.hypot(r.x - l.x, r.y - l.y), Math.hypot(pts[10].x - pts[152].x, pts[10].y - pts[152].y) * 0.42);
  const c = Math.cos(-angle), s = Math.sin(-angle);
  const local = (i: number) => {
    const x = (pts[i].x - origin.x) / unit, y = (pts[i].y - origin.y) / unit;
    return { x: x * c - y * s, y: x * s + y * c };
  };
  return { origin, angle, unit, local, flipped, blink, jaw };
}

const paint = (g: Ctx, fill: string | null, width = 0.045) => {
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (width) { g.strokeStyle = INK; g.lineWidth = width; g.stroke(); }
};
const ellipse = (g: Ctx, x: number, y: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); };
function heart(g: Ctx, x: number, y: number, r: number) {
  g.beginPath(); g.moveTo(x, y + r);
  g.bezierCurveTo(x - r * 1.9, y - r * 0.2, x - r * 0.9, y - r * 1.5, x, y - r * 0.45);
  g.bezierCurveTo(x + r * 0.9, y - r * 1.5, x + r * 1.9, y - r * 0.2, x, y + r);
}
function star(g: Ctx, x: number, y: number, r: number, turn = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
}

function drawEye(g: Ctx, kind: Eyes, side: -1 | 1, look: Pt, blink: number, t: number) {
  const closed = kind === "happy" || kind === "sleep";
  if (kind === "heart") { heart(g, 0, 0, 0.27 + Math.sin(t * 6) * 0.025); paint(g, "#ff2f62"); return; }
  if (kind === "star") { star(g, 0, 0, 0.34, Math.sin(t * 3) * 0.2); paint(g, "#ffd62e"); return; }
  if (kind === "alien") {
    g.save(); g.rotate(side * -0.42); ellipse(g, 0, 0, 0.44, 0.27); paint(g, "#06110c", 0.05);
    g.beginPath(); g.ellipse(-0.14, -0.09, 0.12, 0.05, -0.4, 0, TAU); paint(g, "#d8ffe9", 0); g.restore(); return;
  }
  if (kind === "giant") g.scale(1.65, 1.65);
  const r = kind === "wide" ? 0.34 : 0.28;
  ellipse(g, 0, 0, r, r * (kind === "wide" ? 1.12 : 1));
  if (closed || blink > 0.55) {
    // Pálpebra desenhada: cobre o olho e deixa só o arco.
    paint(g, "#f2b48d");
    g.beginPath();
    if (kind === "happy") g.arc(0, 0.1, 0.17, Math.PI * 1.1, Math.PI * 1.9);
    else g.arc(0, -0.05, 0.18, Math.PI * 0.12, Math.PI * 0.88);
    paint(g, null, 0.07);
    return;
  }
  paint(g, "#fff");
  if (kind === "dizzy") {
    g.beginPath();
    for (let i = 0; i < 50; i++) { const a = i * 0.32 + t * 4 * side; g.lineTo(Math.cos(a) * i * 0.0046, Math.sin(a) * i * 0.0046); }
    paint(g, null, 0.035); return;
  }
  g.save(); g.clip();
  const pr = kind === "wide" ? 0.085 : 0.14;
  ellipse(g, look.x, look.y + (kind === "sad" ? 0.05 : 0), pr, pr); paint(g, INK, 0);
  ellipse(g, look.x - pr * 0.35, look.y - pr * 0.4, pr * 0.32, pr * 0.32); paint(g, "#fff", 0);
  if (kind === "sad" || kind === "angry") {
    const slope = (kind === "sad" ? 1 : -1) * side * 0.16;
    g.beginPath(); g.moveTo(-0.4, -0.12 - slope); g.lineTo(0.4, -0.12 + slope); g.lineTo(0.4, -0.5); g.lineTo(-0.4, -0.5); g.closePath();
    paint(g, "#e7a17b");
  }
  g.restore();
}

function drawMouth(g: Ctx, kind: Mouth, jaw: number, t: number) {
  const open = 0.1 + jaw * 0.35;
  g.beginPath();
  if (kind === "smile" || kind === "grin") {
    const w = kind === "grin" ? 0.58 : 0.5, d = (kind === "grin" ? 0.42 : 0.36) + open;
    g.moveTo(-w, -0.16); g.quadraticCurveTo(0, -0.04, w, -0.16); g.bezierCurveTo(w * 0.85, d, -w * 0.85, d, -w, -0.16); g.closePath();
    paint(g, "#7c1530"); g.save(); g.clip();
    if (kind === "grin") {
      g.fillStyle = "#fff"; g.fillRect(-1, -0.3, 2, 0.33 + open * 0.3);
      g.beginPath(); for (let i = -3; i <= 3; i++) { g.moveTo(i * 0.15, -0.3); g.lineTo(i * 0.15, 0.03 + open * 0.3); } paint(g, null, 0.018);
    } else { g.fillStyle = "#fff"; g.fillRect(-1, -0.3, 2, 0.25); }
    ellipse(g, 0, d * 0.85, 0.24, 0.2); paint(g, "#ff6d83", 0);
    g.restore();
  } else if (kind === "frown") {
    const w = 0.45; g.moveTo(-w, 0.22); g.bezierCurveTo(-w * 0.8, -0.3 - jaw * 0.1, w * 0.8, -0.3 - jaw * 0.1, w, 0.22);
    g.quadraticCurveTo(0, 0.04 + jaw * 0.3, -w, 0.22); g.closePath(); paint(g, "#7c1530");
  } else if (kind === "snarl") {
    const h = 0.17 + jaw * 0.18; g.roundRect(-0.48, -h, 0.96, h * 2, 0.1); paint(g, "#fff");
    g.beginPath(); g.moveTo(-0.48, 0); g.lineTo(0.48, 0);
    for (let i = -2; i <= 2; i++) { g.moveTo(i * 0.16, -h); g.lineTo(i * 0.16, h); } paint(g, null, 0.03);
  } else if (kind === "o") {
    ellipse(g, 0, 0.06, 0.26, 0.32 + jaw * 0.25); paint(g, "#7c1530");
    ellipse(g, 0, 0.24 + jaw * 0.2, 0.15, 0.1); paint(g, "#ff6d83", 0);
  } else if (kind === "wavy") {
    const h = 0.13 + jaw * 0.2;
    for (let i = 0; i <= 24; i++) g.lineTo(-0.44 + i * 0.0367, -h + Math.sin(i * 1.05 + t * 14) * 0.04);
    for (let i = 24; i >= 0; i--) g.lineTo(-0.44 + i * 0.0367, h + Math.sin(i * 1.05 + t * 14) * 0.04);
    g.closePath(); paint(g, "#fff");
  } else {
    const r = 0.17 + Math.sin(t * 2) * 0.05; ellipse(g, 0, 0.02, r * 1.3, r); paint(g, "#7c1530");
  }
}

function drawExtra(g: Ctx, kind: Extra, f: FaceFrame, eyes: [Pt, Pt], mouth: Pt, t: number) {
  const top = f.local(10), sideX = Math.max(Math.abs(f.local(234).x), Math.abs(f.local(454).x));
  const loop = (i: number, speed: number, n: number) => (t * speed + i / n) % 1;
  for (const s of [-1, 1] as const) {
    const e = eyes[s < 0 ? 0 : 1];
    if (kind === "blush") { g.globalAlpha *= 0.55; ellipse(g, s * sideX * 0.62, mouth.y * 0.62, 0.2, 0.12); paint(g, "#ff5c7f", 0); g.globalAlpha /= 0.55; }
    if (kind === "tears") for (let i = 0; i < 2; i++) {
      const p = loop(i, 0.7, 2), y = e.y + 0.3 + p * 1.1, r = 0.1 * (1 - p * 0.3);
      g.beginPath(); g.moveTo(e.x, y - r * 2); g.quadraticCurveTo(e.x + r * 1.7, y + r, e.x, y + r); g.quadraticCurveTo(e.x - r * 1.7, y + r, e.x, y - r * 2);
      paint(g, "#55c8ff", 0.03);
    }
    if (kind === "steam") for (let i = 0; i < 3; i++) {
      const p = loop(i, 0.9, 3), k = 1 - p; g.globalAlpha *= k;
      ellipse(g, s * (sideX + 0.15 + p * 0.75), -0.05 - p * 0.35, 0.1 + p * 0.16, 0.1 + p * 0.13); paint(g, "#fff", 0.03); g.globalAlpha /= k;
    }
    if (kind === "cat") {
      g.beginPath(); g.moveTo(s * 0.3, top.y + 0.02); g.lineTo(s * 0.86, top.y - 0.72); g.lineTo(s * 1.02, top.y + 0.38); g.closePath(); paint(g, "#ff9d3c", 0.05);
      g.beginPath(); g.moveTo(s * 0.5, top.y - 0.04); g.lineTo(s * 0.8, top.y - 0.45); g.lineTo(s * 0.89, top.y + 0.16); g.closePath(); paint(g, "#ffc3cf", 0);
      const n = f.local(1);
      g.beginPath(); for (const a of [-0.14, 0.02, 0.18]) { g.moveTo(n.x + s * 0.32, n.y + 0.1 + a * 0.4); g.lineTo(n.x + s * 1.1, n.y + a * 1.5); }
      g.strokeStyle = "#fff"; g.lineWidth = 0.04; g.stroke();
      if (s > 0) { g.beginPath(); g.moveTo(n.x - 0.17, n.y - 0.1); g.lineTo(n.x + 0.17, n.y - 0.1); g.lineTo(n.x, n.y + 0.12); g.closePath(); paint(g, "#ff6d8f"); }
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = loop(i, 0.35, 4), side = i % 2 ? 1 : -1;
    if (kind === "hearts") { const k = Math.sin(p * Math.PI); if (k > 0.02) { heart(g, side * (sideX + 0.3) + Math.sin(t * 2 + i) * 0.12, 0.5 - p * 1.7, 0.16 * k); paint(g, "#ff2f62", 0.03); } }
    if (kind === "stars") { const a = t * 1.8 + (i * TAU) / 4; star(g, Math.cos(a) * 1.05, top.y - 0.12 + Math.sin(a) * 0.2, 0.15, a); paint(g, "#ffd62e", 0.03); }
    if (kind === "sweat") { const y = top.y + 0.2 + p * 0.9; ellipse(g, side * (sideX * 0.92), y, 0.06, 0.1); paint(g, "#8fdcff", 0.025); }
    if (kind === "zzz" && i < 3) {
      const q = loop(i, 0.35, 3), k = Math.sin(q * Math.PI); g.globalAlpha *= k;
      g.font = `900 ${0.2 + q * 0.3}px sans-serif`; g.lineWidth = 0.05; g.strokeStyle = INK; g.fillStyle = "#fff";
      g.strokeText("Z", 0.75 + q * 0.6, top.y + 0.3 - q * 0.7); g.fillText("Z", 0.75 + q * 0.6, top.y + 0.3 - q * 0.7);
      if (k) g.globalAlpha /= k;
    }
  }
}

export function drawExpression(g: Ctx, f: FaceFrame, e: Expression, amount: number, t: number) {
  const mid = (a: number, b: number) => { const p = f.local(a), q = f.local(b); return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
  const A = { c: mid(33, 133), iris: f.local(468), brow: f.local(105) };
  const B = { c: mid(362, 263), iris: f.local(473), brow: f.local(334) };
  const pair = f.flipped ? [B, A] : [A, B];
  const mouth = mid(61, 291);
  g.save();
  g.translate(f.origin.x, f.origin.y); g.rotate(f.angle); g.scale(f.unit, f.unit);
  g.lineJoin = g.lineCap = "round";
  pair.forEach((p, i) => {
    const side = i ? 1 : -1;
    if (e.eyes) {
      g.save(); g.translate(p.c.x, p.c.y); g.scale(amount, amount);
      const clamp = (v: number) => Math.max(-0.13, Math.min(0.13, v * 1.8));
      drawEye(g, e.eyes, side, { x: clamp(p.iris.x - p.c.x), y: clamp(p.iris.y - p.c.y) }, f.blink, t);
      g.restore();
    }
    if (e.brow) {
      const y = Math.min(p.brow.y, p.c.y - 0.36), [inner, outer] = e.brow;
      g.beginPath(); g.moveTo(p.c.x - side * 0.3, y - inner * amount);
      g.quadraticCurveTo(p.c.x, y - 0.1 - ((inner + outer) / 2) * amount, p.c.x + side * 0.34, y - outer * amount);
      paint(g, null, 0.13);
    }
  });
  if (e.mouth) { g.save(); g.translate(mouth.x, mouth.y); g.scale(amount, amount); drawMouth(g, e.mouth, f.jaw, t); g.restore(); }
  for (const x of e.extras ?? []) drawExtra(g, x, f, [pair[0].c, pair[1].c], mouth, t);
  g.restore();
}
