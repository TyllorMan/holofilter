import { faceFrame, type Pt } from "./draw";

// Distâncias em frações da distância entre os olhos. Valores positivos
// levantam os traços, alargam a boca ou abrem os olhos.
type Pose = {
  corner: number; width: number; inner: number; outer: number;
  cheek: number; eye: number;
};

const poses: Record<string, Pose> = {
  happy:     { corner: .115, width: .055, inner: .025, outer: .045, cheek: .045, eye: -.10 },
  grin:      { corner: .145, width: .09,  inner: .045, outer: .065, cheek: .065, eye: -.18 },
  sad:       { corner: -.12, width: -.02, inner: .115, outer: -.045, cheek: -.02, eye: -.08 },
  angry:     { corner: -.065, width: .01, inner: -.105, outer: .055, cheek: .025, eye: -.22 },
  surprised: { corner: 0, width: -.085, inner: .125, outer: .13, cheek: 0, eye: .23 },
  scared:    { corner: -.055, width: .06, inner: .135, outer: .035, cheek: 0, eye: .18 },
  sleepy:    { corner: -.025, width: 0, inner: -.025, outer: -.065, cheek: 0, eye: -.38 },
};

export const supportsNatural = (id: string) => id === "none" || Object.hasOwn(poses, id);

const sides = [
  // canto da boca, sobrancelha interna e externa, bochecha, pálpebras
  [61, 107, 70, 50, 159, 145],
  [291, 336, 300, 280, 386, 374],
] as const;

// Cada grupo de quatro floats contém centro.xy, raio e variação de abertura.
// O segundo vetor contém o deslocamento do centro no plano da imagem.
export function naturalWarp(pts: Pt[], id: string, strength: number, blink: number, jaw: number, intense = false) {
  const pose = poses[id];
  if (!pose || strength <= 0) return;
  const { unit, angle, flipped } = faceFrame(pts, blink, jaw);
  if (unit < 1e-5) return;
  // Aumenta a área de influência junto com o deslocamento para evitar dobras.
  if (intense) strength = 1.42 * Math.pow(strength, .65);
  const x = Math.cos(angle), y = Math.sin(angle);
  const regions = new Float32Array(48), offsets = new Float32Array(24);
  let index = 0;
  function move(p: Pt, radius: number, across: number, up: number, opening = 0) {
    const dx = (x * across + y * up) * unit * strength;
    const dy = (y * across - x * up) * unit * strength;
    regions.set([p.x + dx, p.y + dy, radius * unit, opening * strength], index * 4);
    offsets.set([dx, dy], index * 2);
    index++;
  }
  for (const [i, [lip, inner, outer, cheek, top, bottom]] of sides.entries()) {
    const sign = (i === 0) !== flipped ? -1 : 1;
    const speech = 1 - .5 * jaw;
    move(pts[lip], intense ? .53 : .42, sign * pose.width * speech, pose.corner * speech);
    if (intense && id === "surprised") {
      // Erguer a sobrancelha inteira preserva o arco entre as extremidades.
      move(pts[i === 0 ? 105 : 334], .52, 0, .15);
    } else {
      move(pts[inner], intense ? .36 : .29, intense && id === "angry" ? -sign * .035 : 0, pose.inner);
      move(pts[outer], intense ? .4 : .33, 0, pose.outer);
    }
    move(pts[cheek], intense ? .48 : .4, 0, pose.cheek);
    const eye = { x: (pts[top].x + pts[bottom].x) / 2, y: (pts[top].y + pts[bottom].y) / 2 };
    move(eye, .255, 0, 0, pose.eye * (1 - blink));
  }
  if (intense && (id === "happy" || id === "grin")) {
    move(pts[13], .32, 0, .034);
  }
  return { regions, offsets, vertical: [-y, x] };
}

// Linha interna dos lábios, do canto 78 ao 308. A textura só ocupa o
// espaço criado entre os lábios e perde força quando a boca já está aberta.
const seam = [[78,78],[191,95],[80,88],[81,178],[82,87],[13,14],[312,317],[311,402],[310,318],[415,324],[308,308]];
const openings: Record<string, number> = { happy: .175, grin: .235, angry: .09, surprised: .31, scared: .195 };

export function mouthWarp(pts: Pt[], id: string, strength: number, jaw: number) {
  if (!openings[id] || strength <= 0) return;
  const a = pts[78], b = pts[308];
  const width = Math.hypot(b.x - a.x, b.y - a.y);
  if (width < .025) return;
  const sign = a.x < b.x ? 1 : -1;
  const x = sign * (b.x - a.x) / width, y = sign * (b.y - a.y) / width;
  const gap = Math.hypot(pts[13].x - pts[14].x, pts[13].y - pts[14].y) / width;
  const fade = Math.max(0, Math.min(1, (.14 - gap) / .105, 1 - jaw * 3));
  const amount = openings[id] * Math.pow(strength, .65) * fade;
  if (amount < .002) return;
  const line = seam.map(([i,j]) => [(pts[i].x + pts[j].x) / 2, (pts[i].y + pts[j].y) / 2]);
  if (sign < 0) line.reverse();
  const center = line[5];
  const balance = ((center[0] - (a.x+b.x)/2)*x + (center[1] - (a.y+b.y)/2)*y) / width;
  const frontal = Math.min(1, Math.max(0, (.22 - Math.abs(balance)) / .12));
  return { line: line.flat(), axis: [x, y, width, amount * frontal], round: id === "surprised" };
}
