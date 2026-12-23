import { supportsNatural } from "./natural";

export type Mouth = "smile" | "grin" | "frown" | "snarl" | "o" | "wavy" | "sleep";
export type Eyes = "round" | "happy" | "sad" | "angry" | "wide" | "heart" | "star" | "sleep" | "dizzy" | "giant" | "alien";
export type Extra = "tears" | "steam" | "hearts" | "sweat" | "zzz" | "blush" | "stars" | "cat";
export type Warp = "bighead" | "alien" | "swirl";

export interface Expression {
  id: string;
  label: string;
  icon: string;
  mouth?: Mouth;
  eyes?: Eyes;
  /** Deslocamento da ponta interna/externa da sobrancelha (positivo = para cima). */
  brow?: [inner: number, outer: number];
  extras?: Extra[];
  /** Cor RGB somada ao desenho, 0..1. */
  tint?: [number, number, number];
  warp?: Warp;
}

export const EXPRESSIONS: Expression[] = [
  { id: "none", label: "Nenhuma", icon: "🙂" },
  { id: "happy", label: "Feliz", icon: "😊", mouth: "smile", eyes: "happy", brow: [0.08, 0.02], extras: ["blush"] },
  { id: "grin", label: "Sorrindo", icon: "😁", mouth: "grin", eyes: "round", brow: [0.12, 0.05], extras: ["blush"] },
  { id: "sad", label: "Triste", icon: "😢", mouth: "frown", eyes: "sad", brow: [0.16, -0.12], extras: ["tears"], tint: [-0.06, -0.01, 0.12] },
  { id: "angry", label: "Bravo", icon: "😡", mouth: "snarl", eyes: "angry", brow: [-0.14, 0.14], extras: ["steam"], tint: [0.2, -0.05, -0.07] },
  { id: "surprised", label: "Surpreso", icon: "😮", mouth: "o", eyes: "wide", brow: [0.24, 0.18] },
  { id: "scared", label: "Assustado", icon: "😱", mouth: "wavy", eyes: "wide", brow: [0.22, -0.02], extras: ["sweat"], tint: [-0.04, 0.02, 0.08] },
  { id: "love", label: "Apaixonado", icon: "😍", mouth: "smile", eyes: "heart", brow: [0.12, 0.04], extras: ["hearts", "blush"], tint: [0.08, -0.02, 0.03] },
  { id: "amazed", label: "Deslumbrado", icon: "🤩", mouth: "grin", eyes: "star", brow: [0.18, 0.1], extras: ["stars"] },
  { id: "sleepy", label: "Com sono", icon: "😴", mouth: "sleep", eyes: "sleep", brow: [0, -0.06], extras: ["zzz"] },
  { id: "dizzy", label: "Tonto", icon: "😵", mouth: "wavy", eyes: "dizzy", brow: [0.1, -0.05], extras: ["stars"], tint: [-0.02, 0.07, -0.03] },
  { id: "cat", label: "Gatinho", icon: "😺", extras: ["cat", "blush"] },
  { id: "bighead", label: "Cabeção", icon: "🎈", warp: "bighead" },
  { id: "bigeyes", label: "Olhões", icon: "👀", eyes: "giant", brow: [0.3, 0.22] },
  { id: "alien", label: "Alien", icon: "👽", eyes: "alien", warp: "alien", tint: [-0.1, 0.16, -0.04] },
  { id: "swirl", label: "Redemoinho", icon: "🌀", warp: "swirl" },
];

/** `code` é o valor usado no fragment shader. */
export const STYLES = [
  { id: "natural", label: "Natural", code: 0 },
  { id: "intense", label: "Intenso", code: 0 },
  { id: "comic", label: "Quadrinhos", code: 1 },
  { id: "hologram", label: "Holograma", code: 2 },
  { id: "neon", label: "Neon", code: 3 },
  { id: "thermal", label: "Térmico", code: 4 },
  { id: "pixel", label: "Pixel", code: 5 },
  { id: "glitch", label: "Glitch", code: 6 },
  { id: "mesh", label: "Malha 3D", code: 7 },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];

const NATURAL = EXPRESSIONS.filter((e) => supportsNatural(e.id));
export const usesFace = (style: StyleId) => style === "natural" || style === "intense";
export const expressionsFor = (style: StyleId) => usesFace(style) ? NATURAL : EXPRESSIONS;
