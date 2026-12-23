export const labels = {
  neutral: "Neutro", happy: "Feliz", grin: "Sorrindo", sad: "Triste",
  angry: "Bravo", surprised: "Surpreso", scared: "Assustado", sleepy: "Com sono",
};
export type Detection = keyof typeof labels;

// Ajustes RGB nos tons médios com a intensidade no máximo.
export const tones: Record<Detection, readonly [number, number, number]> = {
  neutral: [0, 0, 0],
  happy: [-.12, .04, .24],      // azul-céu
  grin: [-.12, .19, .14],       // turquesa
  sad: [.04, -.10, .17],        // violeta
  angry: [.25, -.11, -.10],     // vermelho
  surprised: [.20, .12, -.13],  // dourado
  scared: [-.10, .14, -.08],    // verde
  sleepy: [-.09, -.10, .15],    // índigo
};

// Heurísticas de movimentos visíveis, não uma leitura do estado emocional.
export function classify(shape: (name: string) => number): Detection {
  const pair = (name: string) => (shape(name + "Left") + shape(name + "Right")) / 2;
  const smile = pair("mouthSmile"), frown = pair("mouthFrown");
  const open = shape("jawOpen"), raised = shape("browInnerUp");
  const wide = pair("eyeWide"), down = pair("browDown");
  if (smile > .67 || (smile > .4 && open > .13)) return "grin";
  if (smile > .27) return "happy";
  if (Math.min(shape("eyeBlinkLeft"), shape("eyeBlinkRight")) > .58) return "sleepy";
  if (wide > .22 && (pair("mouthStretch") > .18 || frown > .16 || down > .26)) return "scared";
  if ((open > .23 && (raised > .24 || wide > .14 || pair("browOuterUp") > .28)) ||
      (wide > .35 && raised > .4)) return "surprised";
  if (down > .68 || (down > .38 && (pair("eyeSquint") > .45 || pair("mouthPress") > .32))) return "angry";
  if (frown > .28 || (raised > .32 && frown > .10)) return "sad";
  return "neutral";
}

export class ExpressionTracker {
  private current: Detection | null = null;
  private candidate: Detection | null = null;
  private since = 0;

  update(next: Detection | null, now: number, photo: boolean) {
    if (this.candidate !== next) {
      this.candidate = next;
      this.since = now;
    }
    const delay = next === "sleepy" ? 950 : next === "neutral" ? 600 : 350;
    if (!next || photo || now - this.since >= delay) this.current = next;
    return this.current;
  }
}
