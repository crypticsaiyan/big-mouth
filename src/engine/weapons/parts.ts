import { COLORS } from "../../../shared/blueprint";
import type { BufferGeometry, Matrix4 } from "three";
import type { Material, Shape } from "../../../shared/recipe";
import { cutout, G, lathe, noodle, poly, Sculpt, type PieceOptions } from "../gfx/sculpt";
import { paintedPiece } from "./relics";

/** The kit: 58 shapes, each about one unit big. The forge picks and places them, this file decides how good they look. */
export interface Finish {
  metal: number;
  gloss: number;
  glow: number;
}

export const FINISH: Record<Material, Finish> = {
  metal: { metal: 1, gloss: 1, glow: 0 }, gold: { metal: 1, gloss: 1, glow: 0.06 }, glass: { metal: 0.5, gloss: 1, glow: 0.12 },
  ice: { metal: 0.55, gloss: 1, glow: 0.08 }, plastic: { metal: 0, gloss: 1, glow: 0 }, slime: { metal: 0.25, gloss: 1, glow: 0.08 },
  food: { metal: 0, gloss: 0.6, glow: 0 }, flesh: { metal: 0, gloss: 0.5, glow: 0 }, wood: { metal: 0, gloss: 0.15, glow: 0 },
  stone: { metal: 0, gloss: 0, glow: 0 }, plant: { metal: 0, gloss: 0.3, glow: 0 }, cloth: { metal: 0, gloss: 0, glow: 0 }, paper: { metal: 0, gloss: 0, glow: 0 },
};

const cache = new Map<string, BufferGeometry>();
const geo = (key: string, make: () => BufferGeometry) => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
};
const INK = "#1c0d24";
const CREAM = "#fff1d6";

type Put = (g: BufferGeometry, o?: Partial<PieceOptions>) => void;

const regular = (points: number, inner: number, outer = 0.5): [number, number][] =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });

const KIT: Record<Shape, (put: Put) => void> = {
  ball: (p) => p(G.ball()),
  box: (p) => p(G.box(0.1)),
  rod: (p) => p(G.rod()),
  cone: (p) => p(G.cone()),
  pyramid: (p) => p(geo("pyr", () => G.cone(4).clone().rotateY(Math.PI / 4).scale(1.35, 1, 1.35))),
  ring: (p) => p(G.ring()),
  disc: (p) => p(geo("disc", () => lathe([[0.44, -0.5], [0.5, -0.36], [0.5, 0.36], [0.44, 0.5], [0, 0.5]], 26, true).rotateX(Math.PI / 2)), { scale: [1, 1, 0.3] }),
  dome: (p) => p(G.dome(), { at: [0, -0.25, 0] }),
  pill: (p) => p(G.pill()),
  tube: (p) => p(geo("tube", () => lathe([[0.36, -0.5], [0.5, -0.5], [0.5, 0.5], [0.36, 0.5], [0.36, -0.5]], 22)), {}),
  wedge: (p) => p(geo("wedge", () => poly([[-0.5, -0.45], [0.5, -0.45], [0, 0.5]], 1, 0.06))),
  coil: (p) => p(geo("coil", () => noodle(Array.from({ length: 41 }, (_, i) => [Math.cos(i * 0.62) * 0.38, i / 40 - 0.5, Math.sin(i * 0.62) * 0.38]), 0.1, 130, 7))),
  blade: (p) => {
    p(geo("blade", () => poly([[-0.17, -0.5], [0.17, -0.5], [0.21, 0.22], [0, 0.52], [-0.21, 0.22]], 0.16, 0.055)), { metal: 1, gloss: 1 });
    p(G.box(0.05), { scale: [0.045, 0.72, 0.19], at: [0, -0.08, 0], color: "#c9cfe0" });
  },
  axe: (p) => p(geo("axe", () => cutout((s) => {
    s.moveTo(-0.12, -0.16); s.lineTo(0.12, -0.2); s.quadraticCurveTo(0.3, -0.42, 0.5, -0.5); s.quadraticCurveTo(0.64, 0, 0.5, 0.5);
    s.quadraticCurveTo(0.3, 0.42, 0.12, 0.2); s.lineTo(-0.12, 0.16); s.lineTo(-0.36, 0); s.closePath();
  }, 0.2, 0.06)), { metal: 1, gloss: 1 }),
  spike: (p) => p(geo("spike", () => lathe([[0.24, -0.5], [0.2, -0.3], [0.12, 0.05], [0.001, 0.5]], 12, true))),
  hook: (p) => p(geo("hook", () => noodle([[0, -0.5, 0], [0, 0.05, 0], [0.06, 0.32, 0], [0.26, 0.42, 0], [0.42, 0.26, 0], [0.36, 0.02, 0]], (t) => 0.1 * (1 - t * 0.75), 30, 9))),
  barrel: (p) => {
    p(geo("barrel", () => lathe([[0.34, -0.5], [0.4, -0.46], [0.36, -0.1], [0.32, 0.3], [0.42, 0.34], [0.42, 0.5], [0.27, 0.5], [0.25, 0.1]], 22, true)));
    p(G.rod(), { at: [0, 0.37, 0], scale: [0.52, 0.1, 0.52], color: INK, metal: 0, gloss: 0 });
  },
  gear: (p) => p(geo("gear", () => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 9; i++) for (const [da, r] of [[-0.24, 0.36], [-0.15, 0.5], [0.15, 0.5], [0.24, 0.36]] as const) {
      const a = (i / 9) * Math.PI * 2 + da;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return poly(pts, 0.3, 0.05);
  })),
  wheel: (p) => {
    p(geo("wheel", () => lathe([[0.3, -0.5], [0.46, -0.44], [0.5, -0.2], [0.5, 0.2], [0.46, 0.44], [0.3, 0.5], [0, 0.4]], 24, true).rotateZ(Math.PI / 2)));
    p(G.rod(), { scale: [0.46, 1.04, 0.46], rot: [0, 0, 90], color: CREAM });
    p(G.rod(), { scale: [0.16, 1.14, 0.16], rot: [0, 0, 90], color: INK });
  },
  bottle: (p) => {
    p(geo("bottle", () => lathe([[0.26, -0.5], [0.3, -0.45], [0.3, 0.02], [0.24, 0.16], [0.11, 0.26], [0.1, 0.42], [0, 0.42]], 20, true)), { gloss: 1 });
    p(G.rod(), { at: [0, 0.45, 0], scale: [0.26, 0.1, 0.26], color: CREAM });
    p(G.rod(), { at: [0, -0.2, 0], scale: [0.62, 0.26, 0.62], color: CREAM });
  },
  cup: (p) => {
    p(geo("cup", () => lathe([[0.26, -0.5], [0.3, -0.46], [0.4, 0.5], [0.34, 0.5], [0.26, -0.3], [0, -0.3]], 22, true)));
    p(G.ring(0.09), { at: [0.42, 0, 0], scale: [0.5, 0.6, 0.5] });
    p(G.rod(), { at: [0, 0.32, 0], scale: [0.68, 0.05, 0.68], color: "#6b3218" });
  },
  spoon: (p) => {
    p(geo("spoonbowl", () => lathe([[0.001, -0.24], [0.2, -0.2], [0.34, -0.08], [0.38, 0.03], [0.34, 0.03], [0.28, -0.06], [0.15, -0.14], [0.001, -0.17]], 22).rotateX(Math.PI / 2)), { at: [0, 0.27, 0.04], scale: [0.72, 0.86, 0.72] });
    p(geo("handle", () => noodle([[0, -0.5, 0.02], [0, -0.2, -0.03], [0, 0.02, 0]], (t) => 0.085 - t * 0.04, 18, 9)));
  },
  fork: (p) => {
    p(geo("handle2", () => noodle([[0, -0.5, 0.02], [0, -0.2, -0.03], [0, 0.1, 0]], (t) => 0.085 - t * 0.035, 18, 9)));
    p(geo("forkhead", () => noodle([[-0.17, 0.2, 0], [-0.1, 0.08, 0], [0, 0.05, 0], [0.1, 0.08, 0], [0.17, 0.2, 0]], 0.05, 18, 8)));
    for (const x of [-0.17, 0, 0.17]) p(geo("tine", () => lathe([[0.045, -0.2], [0.045, 0.1], [0.001, 0.2]], 8, true)), { at: [x, 0.3, 0] });
  },
  magnet: (p) => {
    p(geo("magnet", () => noodle([[-0.34, 0.25, 0], [-0.35, -0.02, 0], [-0.25, -0.27, 0], [0, -0.37, 0], [0.25, -0.27, 0], [0.35, -0.02, 0], [0.34, 0.25, 0]], 0.14, 34, 12)));
    for (const x of [-0.34, 0.34]) p(G.rod(), { at: [x, 0.35, 0], scale: [0.29, 0.24, 0.29], color: "#e8e8f4", metal: 1 });
  },
  bell: (p) => {
    p(geo("bell", () => lathe([[0.5, -0.4], [0.48, -0.34], [0.36, -0.2], [0.3, 0.1], [0.22, 0.3], [0.08, 0.38], [0.001, 0.4]], 24, true)));
    p(G.ball(), { at: [0, -0.43, 0], scale: 0.2, color: INK });
    p(G.ring(), { at: [0, 0.42, 0], scale: 0.22 });
  },
  anvil: (p) => p(geo("anvil", () => cutout((s) => {
    s.moveTo(-0.36, -0.36); s.lineTo(0.36, -0.36); s.lineTo(0.32, -0.22); s.quadraticCurveTo(0.14, -0.15, 0.14, 0); s.lineTo(0.3, 0.08); s.lineTo(0.36, 0.34);
    s.lineTo(-0.2, 0.34); s.quadraticCurveTo(-0.34, 0.3, -0.52, 0.24); s.quadraticCurveTo(-0.34, 0.06, -0.14, 0); s.quadraticCurveTo(-0.14, -0.15, -0.32, -0.22); s.closePath();
  }, 0.4, 0.05))),
  key: (p) => {
    p(G.ring(0.13), { at: [0, 0.3, 0], scale: [0.42, 0.42, 0.5] });
    p(G.rod(), { at: [0, -0.16, 0], scale: [0.11, 0.66, 0.11] });
    p(G.box(0.05), { at: [0.12, -0.4, 0], scale: [0.2, 0.09, 0.1] });
    p(G.box(0.05), { at: [0.1, -0.25, 0], scale: [0.15, 0.08, 0.1] });
  },
  trumpet: (p) => {
    p(geo("trumpet", () => lathe([[0.07, -0.5], [0.08, -0.1], [0.12, 0.15], [0.24, 0.36], [0.46, 0.5], [0.4, 0.5], [0.18, 0.34], [0.06, 0.1]], 22, true)));
    p(G.ring(0.08), { at: [0, -0.45, 0], rot: [90, 0, 0], scale: 0.26 });
  },
  propeller: (p) => {
    for (const r of [0, 120, 240]) p(geo("prop", () => lathe([[0.001, 0], [0.11, 0.18], [0.12, 0.36], [0.001, 0.5]], 12)), { rot: [0, 0, r], scale: [1, 1, 0.3] });
    p(G.ball(), { scale: 0.22, color: CREAM });
  },
  fish: (p) => {
    p(geo("fish", () => lathe([[0.001, -0.34], [0.07, -0.3], [0.15, -0.12], [0.24, 0.1], [0.22, 0.3], [0.13, 0.44], [0.001, 0.5]], 18).rotateX(Math.PI / 2)), { scale: [0.72, 1.3, 1], gloss: 1 });
    p(geo("tail", () => poly([[0, 0.1], [0.26, 0.34], [0.2, 0.04], [0.26, -0.3], [0, -0.06]], 0.1, 0.03).rotateY(-Math.PI / 2)), { at: [0, 0, -0.29], rot: [0, 180, 0], scale: [1, 1, 0.9] });
    p(geo("fin", () => poly([[-0.18, 0], [0.1, 0], [-0.12, 0.24]], 0.08, 0.025).rotateY(-Math.PI / 2)), { at: [0, 0.26, 0.05] });
    for (const x of [-1, 1]) {
      p(G.ball(12), { at: [x * 0.125, 0.09, 0.31], scale: [0.07, 0.15, 0.15], color: "#ffffff" });
      p(G.ball(10), { at: [x * 0.155, 0.09, 0.33], scale: [0.04, 0.075, 0.075], color: INK });
    }
  },
  bird: (p) => {
    p(G.ball(), { scale: [0.55, 0.55, 0.75] });
    p(G.ball(), { at: [0, 0.27, 0.27], scale: 0.42 });
    p(G.cone(10), { at: [0, 0.25, 0.54], rot: [90, 0, 0], scale: [0.16, 0.24, 0.12], color: "#ff9a1f" });
    for (const x of [-1, 1]) {
      p(G.ball(10), { at: [x * 0.15, 0.34, 0.4], scale: 0.12, color: "#ffffff" });
      p(G.ball(8), { at: [x * 0.17, 0.35, 0.45], scale: 0.06, color: INK });
      p(geo("birdwing", () => poly([[0, 0.1], [0.4, 0.26], [0.32, 0.02], [0.2, -0.12], [0, -0.1]], 0.1, 0.03)), { at: [x * 0.2, 0.05, -0.05], rot: [-70, 0, 0], scale: [x, 1, 1] });
    }
    p(G.cone(6), { at: [0, 0.06, -0.42], rot: [-110, 0, 0], scale: [0.3, 0.3, 0.1] });
  },
  bee: (p) => {
    p(G.ball(16), { scale: [0.56, 0.56, 0.86], color: "#ffc52e" });
    for (const z of [-0.2, 0.04]) p(G.ring(0.1), { at: [0, 0, z], scale: [0.62 - Math.abs(z) * 0.4, 0.62 - Math.abs(z) * 0.4, 0.6], color: INK });
    p(G.cone(8), { at: [0, 0, -0.5], rot: [-90, 0, 0], scale: [0.12, 0.22, 0.12], color: INK });
    for (const x of [-1, 1]) {
      p(G.ball(12), { at: [x * 0.34, 0.32, 0], rot: [0, x * -20, x * 30], scale: [0.56, 0.1, 0.32], color: "#e4f7ff", gloss: 1 });
      p(G.ball(9), { at: [x * 0.14, 0.09, 0.36], scale: 0.18, color: "#ffffff" });
      p(G.ball(7), { at: [x * 0.13, 0.09, 0.43], scale: 0.09, color: INK });
    }
  },
  wing: (p) => p(geo("wing", () => cutout((s) => {
    s.moveTo(-0.5, -0.12); s.quadraticCurveTo(-0.4, 0.4, 0.1, 0.46); s.quadraticCurveTo(0.44, 0.48, 0.5, 0.3); s.quadraticCurveTo(0.34, 0.26, 0.4, 0.1);
    s.quadraticCurveTo(0.2, 0.12, 0.22, -0.08); s.quadraticCurveTo(0.02, -0.04, 0.02, -0.24); s.quadraticCurveTo(-0.3, -0.12, -0.5, -0.12);
  }, 0.14, 0.04))),
  leaf: (p) => p(geo("leaf", () => cutout((s) => { s.moveTo(0, -0.5); s.quadraticCurveTo(0.42, -0.05, 0, 0.5); s.quadraticCurveTo(-0.42, -0.05, 0, -0.5); }, 0.1, 0.03))),
  flower: (p) => {
    for (let i = 0; i < 6; i++) p(G.ball(12), { at: [Math.cos(i * 1.047) * 0.29, Math.sin(i * 1.047) * 0.29, 0], scale: [0.34, 0.34, 0.16] });
    p(G.ball(14), { scale: [0.34, 0.34, 0.26], color: "#ffc52e" });
  },
  mushroom: (p) => {
    p(geo("cap", () => lathe([[0.2, 0], [0.46, 0], [0.5, 0.08], [0.42, 0.28], [0.24, 0.42], [0.001, 0.46]], 22, true)), { at: [0, 0.03, 0] });
    p(geo("stem", () => lathe([[0.2, -0.5], [0.22, -0.4], [0.15, 0], [0.17, 0.1]], 16, true)), { color: CREAM });
    for (const [x, y, z] of [[0.28, 0.27, 0.26], [-0.25, 0.32, 0.22], [0, 0.46, -0.1], [0.3, 0.3, -0.2], [-0.32, 0.22, -0.2]] as const) p(G.ball(10), { at: [x, y, z], scale: 0.17, color: CREAM });
  },
  bone: (p) => {
    p(G.rod(), { scale: [0.17, 0.75, 0.17] });
    for (const x of [-0.1, 0.1]) for (const y of [-0.39, 0.39]) p(G.ball(14), { at: [x, y, 0], scale: 0.25 });
  },
  skull: (p) => {
    p(G.ball(), { at: [0, 0.1, 0], scale: [0.86, 0.8, 0.86] });
    p(G.box(0.12), { at: [0, -0.32, 0.12], scale: [0.5, 0.32, 0.5] });
    for (const x of [-0.19, 0.19]) p(G.ball(14), { at: [x, 0.06, 0.36], scale: [0.25, 0.28, 0.16], color: INK });
    p(G.cone(3), { at: [0, -0.1, 0.42], scale: [0.12, 0.13, 0.08], color: INK });
    for (const x of [-0.12, 0, 0.12]) p(G.box(0.04), { at: [x, -0.4, 0.37], scale: [0.03, 0.17, 0.03], color: INK });
  },
  tentacle: (p) => {
    p(geo("tent", () => noodle([[0, -0.5, 0], [0.12, -0.22, 0], [-0.05, 0.05, 0.05], [-0.1, 0.3, 0], [0.12, 0.46, 0], [0.26, 0.32, 0]], (t) => 0.17 * (1 - t * 0.8), 34, 11)));
    for (const [x, y] of [[0.05, -0.33], [0.07, -0.18], [0, -0.03], [-0.06, 0.1]] as const) p(G.ball(9), { at: [x, y, 0.13], scale: 0.1, color: CREAM });
  },
  paw: (p) => {
    p(G.ball(), { at: [0, -0.08, 0], scale: [0.8, 0.7, 0.55] });
    for (const [x, y] of [[-0.28, 0.24], [-0.1, 0.36], [0.1, 0.36], [0.28, 0.24]] as const) {
      p(G.ball(12), { at: [x, y, 0.05], scale: 0.26 });
      p(G.cone(8), { at: [x, y + 0.13, 0.12], rot: [20, 0, 0], scale: [0.09, 0.18, 0.09], color: CREAM });
    }
    p(G.ball(12), { at: [0, -0.1, 0.24], scale: [0.36, 0.28, 0.14], color: "#ff7a8a" });
  },
  hand: (p) => {
    p(G.box(0.2), { at: [0, -0.1, 0], scale: [0.62, 0.58, 0.42] });
    for (const x of [-0.22, -0.075, 0.075, 0.22]) p(G.pill(), { at: [x, 0.28, 0.02], scale: [0.16, 0.46, 0.18] });
    p(G.pill(), { at: [0.36, 0.02, 0.05], rot: [0, 0, -45], scale: [0.17, 0.42, 0.19] });
    p(G.rod(), { at: [0, -0.43, 0], scale: [0.52, 0.16, 0.42], color: CREAM });
  },
  heart: (p) => p(geo("heart", () => cutout((s) => {
    s.moveTo(0, -0.46); s.bezierCurveTo(-0.62, -0.02, -0.48, 0.46, -0.22, 0.44); s.bezierCurveTo(-0.08, 0.43, 0, 0.32, 0, 0.24);
    s.bezierCurveTo(0, 0.32, 0.08, 0.43, 0.22, 0.44); s.bezierCurveTo(0.48, 0.46, 0.62, -0.02, 0, -0.46);
  }, 0.38, 0.1)), { gloss: 1 }),
  eye: (p) => {
    p(G.ball(), { color: "#ffffff", gloss: 1 });
    p(G.ball(16), { at: [0, 0, 0.27], scale: [0.56, 0.56, 0.5] });
    p(G.ball(14), { at: [0, 0, 0.41], scale: [0.3, 0.3, 0.26], color: INK, gloss: 1 });
  },
  mouth: (p) => {
    p(G.ball(), { scale: [0.8, 0.5, 0.3], color: "#4a0f24" });
    p(geo("lips", () => noodle([[-0.45, 0, 0.06], [-0.2, 0.22, 0.12], [0, 0.17, 0.14], [0.2, 0.22, 0.12], [0.45, 0, 0.06], [0.2, -0.24, 0.12], [0, -0.28, 0.14], [-0.2, -0.24, 0.12]], 0.09, 44, 10, true)), { gloss: 1 });
    p(G.box(0.05), { at: [0, 0.09, 0.13], scale: [0.46, 0.1, 0.06], color: CREAM });
  },
  feather: (p) => {
    p(geo("feather", () => cutout((s) => { s.moveTo(0, -0.34); s.quadraticCurveTo(0.26, -0.1, 0.16, 0.26); s.quadraticCurveTo(0.1, 0.44, 0, 0.5); s.quadraticCurveTo(-0.22, 0.2, -0.2, -0.02); s.lineTo(-0.1, 0); s.quadraticCurveTo(-0.16, -0.2, 0, -0.34); }, 0.08, 0.025)));
    p(G.rod(), { at: [0, -0.1, 0], scale: [0.035, 0.8, 0.12], color: CREAM });
  },
  star: (p) => p(geo("star", () => poly(regular(5, 0.24), 0.26, 0.06)), { gloss: 1 }),
  bolt: (p) => p(geo("bolt", () => poly([[0.08, 0.5], [-0.28, -0.06], [-0.04, -0.06], [-0.1, -0.5], [0.28, 0.12], [0.04, 0.12], [0.24, 0.5]], 0.22, 0.04)), { glow: 0.5 }),
  flame: (p) => {
    p(geo("flame", () => lathe([[0.001, -0.5], [0.26, -0.42], [0.36, -0.2], [0.28, 0.06], [0.12, 0.28], [0.001, 0.5]], 12)), { glow: 0.55, metal: 0 });
    p(G.ball(), { at: [0.03, -0.17, 0.1], scale: [0.5, 0.52, 0.66], color: "#ffe14a", glow: 0.9, metal: 0 });
  },
  drop: (p) => p(geo("drop", () => lathe([[0.001, -0.5], [0.24, -0.42], [0.34, -0.2], [0.25, 0.06], [0.1, 0.3], [0.001, 0.5]], 18)), { gloss: 1, metal: 0.4 }),
  snowflake: (p) => {
    for (const r of [0, 60, 120]) p(G.box(0.05), { rot: [0, 0, r], scale: [0.11, 1, 0.3] });
    for (let i = 0; i < 6; i++) p(G.box(0.05), { at: [Math.sin(i * 1.047) * 0.34, Math.cos(i * 1.047) * 0.34, 0], rot: [0, 0, -i * 60 + 90], scale: [0.09, 0.3, 0.26] });
  },
  cloud: (p) => {
    for (const [x, y, z, s] of [[0, 0.05, 0, 0.62], [-0.27, -0.05, 0.02, 0.44], [0.28, -0.05, 0, 0.46], [0.08, -0.08, 0.18, 0.42], [-0.08, -0.06, -0.16, 0.44]] as const) p(G.ball(14), { at: [x, y, z], scale: s });
  },
  crystal: (p) => {
    p(geo("xtal", () => lathe([[0.001, -0.5], [0.22, -0.3], [0.25, 0.2], [0.001, 0.5]], 6).toNonIndexed()), { metal: 0.8, gloss: 1, glow: 0.12 });
  },
  note: (p) => {
    for (const x of [-0.24, 0.24]) {
      p(G.ball(14), { at: [x - 0.07, -0.34, 0], rot: [0, 0, 20], scale: [0.32, 0.24, 0.24] });
      p(G.box(0.03), { at: [x + 0.06, 0.02, 0], scale: [0.08, 0.76, 0.12] });
    }
    p(G.box(0.04), { at: [0.06, 0.38, 0], rot: [0, 0, 6], scale: [0.58, 0.17, 0.14] });
  },
  book: (p) => {
    p(G.box(0.06), { scale: [0.78, 1, 0.34] });
    p(G.box(0.03), { at: [0.05, 0, 0], scale: [0.78, 0.9, 0.24], color: CREAM });
    p(G.box(0.03), { at: [0, 0.16, 0.17], scale: [0.44, 0.16, 0.05], color: "#ffc52e" });
  },
  hat: (p) => {
    p(geo("brim", () => lathe([[0.4, -0.5], [0.5, -0.45], [0.5, -0.4], [0.3, -0.37]], 24, true)));
    p(geo("top", () => lathe([[0.29, -0.4], [0.28, 0], [0.33, 0.48], [0.29, 0.5], [0, 0.5]], 22, true)));
    p(G.rod(), { at: [0, -0.28, 0], scale: [0.61, 0.18, 0.61], color: "#e5303b" });
  },
  boot: (p) => {
    p(G.rod(), { at: [0, 0.18, -0.16], scale: [0.42, 0.62, 0.44] });
    p(G.pill(), { at: [0, -0.24, 0.06], rot: [90, 0, 0], scale: [0.44, 0.9, 0.42] });
    p(G.box(0.1), { at: [0, -0.43, 0.06], scale: [0.46, 0.14, 0.92], color: INK });
    p(G.rod(), { at: [0, 0.46, -0.16], scale: [0.52, 0.1, 0.54], color: CREAM });
  },
  crown: (p) => {
    p(geo("crown", () => lathe([[0.42, -0.3], [0.44, 0], [0.38, 0], [0.36, -0.3]], 24, true)), { metal: 1, gloss: 1 });
    for (let i = 0; i < 6; i++) {
      p(G.cone(6), { at: [Math.cos(i * 1.047) * 0.4, 0.14, Math.sin(i * 1.047) * 0.4], scale: [0.24, 0.4, 0.14], metal: 1 });
      p(G.ball(9), { at: [Math.cos(i * 1.047) * 0.4, 0.36, Math.sin(i * 1.047) * 0.4], scale: 0.12, color: "#e5303b" });
    }
  },
  umbrella: (p) => {
    p(geo("brolly", () => lathe([[0.5, 0], [0.42, 0.2], [0.24, 0.34], [0.001, 0.4], [0.001, 0.34], [0.22, 0.28], [0.38, 0.16], [0.46, 0]], 8).toNonIndexed()), { at: [0, 0.08, 0] });
    p(G.rod(), { at: [0, -0.02, 0], scale: [0.05, 0.92, 0.05], color: INK });
    p(geo("crook", () => noodle([[0, 0, 0], [0, -0.1, 0], [0.07, -0.15, 0], [0.14, -0.1, 0]], 0.035, 14, 7)), { at: [0, -0.36, 0], color: "#c98a2b" });
  },
  banana: (p) => {
    p(geo("banana", () => noodle([[0.2, -0.48, 0], [-0.02, -0.3, 0], [-0.12, 0, 0], [-0.02, 0.3, 0], [0.18, 0.46, 0]], (t) => 0.05 + Math.sin(t * Math.PI) * 0.12, 26, 6)));
    p(G.rod(), { at: [0.21, 0.48, 0], rot: [0, 0, -45], scale: [0.09, 0.12, 0.09], color: "#6b3a1d" });
  },
};

/** Pure black swallows the shading and leaves a hole in the picture, so black things are drawn in slate like in a film. */
const SLATE = "#473d63";

export function addPart(sculpt: Sculpt, shape: Shape, wanted: string, finish: Finish, matrix: Matrix4): void {
  const color = wanted === COLORS.black ? SLATE : wanted;
  const painted = paintedPiece(shape, () => {
    const plain = new Sculpt();
    KIT[shape]((g, o = {}) => plain.add(g, { color, ...o }));
    return plain.geometry();
  });
  if (painted) return void sculpt.add(painted, { color, metal: finish.metal, gloss: finish.gloss, glow: finish.glow }, matrix);
  KIT[shape]((g, o = {}) => sculpt.add(g, { color, metal: finish.metal, gloss: finish.gloss, glow: finish.glow, ...o }, matrix));
}
