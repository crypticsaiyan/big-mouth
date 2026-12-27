import { type BufferGeometry } from "three";
import { cutout, G, lathe, matrixOf, noodle, Sculpt, type V3 } from "../../gfx/sculpt";
import { SCREEN } from "../../world/screen";

const PURPLE = "#8147c4", GOLD = "#ffc02a", CORAL = "#f2683a", TEAL = "#1fa39a", CREAM = "#fff1dc", WOOD = "#9a5b30", WOOD2 = "#7c4522", STEEL = "#6d6a8c", RED = "#ec2f3f", STONE = "#e3bd9a";
const LEAF = ["#5fb524", "#8ad43a", "#3f8f1c", "#a8e34e"];

/** One leaf of a palm: a bent spine with fingers on both sides. */
function frond(s: Sculpt, top: V3, turn: number, long: number, droop: number, color: string): void {
  const a = (turn * Math.PI) / 180, at = (t: number): V3 => [top[0] + Math.sin(a) * long * t, top[1] + Math.sin(t * 2.2) * long * 0.26 - t * t * long * droop, top[2] + Math.cos(a) * long * t];
  s.add(noodle([at(0), at(0.33), at(0.66), at(1)], (t) => 0.07 * (1 - t) + 0.02, 10, 5), { color: LEAF[2]! });
  for (let i = 1; i <= 12; i++) for (const side of [-1, 1]) {
    const t = i / 12.4, [x, y, z] = at(t), reach = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.7 + 0.36;
    const sx = Math.cos(a) * side, sz = -Math.sin(a) * side;
    s.add(G.ball(6), { at: [x + (sx * 0.5 + Math.sin(a) * 0.3) * reach, y - 0.16 * reach, z + (sz * 0.5 + Math.cos(a) * 0.3) * reach], rot: [0, turn + side * 58, side > 0 ? -18 : 18], scale: [0.5, 0.08, 1.5 * reach], color });
  }
}

export function palm(kind: number): BufferGeometry {
  const s = new Sculpt(), tall = 7.4 + kind * 1.3, bow = kind ? -1.5 : 1.3;
  const trunk = (t: number): V3 => [bow * t * t, tall * t, Math.sin(t * 3) * 0.3];
  for (let i = 0; i < 15; i++) {
    const [x, y, z] = trunk(i / 15), [x2] = trunk((i + 1) / 15);
    s.add(G.rod(0.5, 0.4, 10), { at: [x, y + 0.25, z], rot: [0, i * 24, -(x2 - x) * 80], scale: [0.72 - i * 0.022, 0.56, 0.72 - i * 0.022], color: i % 2 ? "#b27a45" : "#9c6636" });
  }
  const top = trunk(1);
  for (let i = 0; i < 9; i++) frond(s, top, i * 40 + kind * 20, 3.3 + (i % 3) * 0.35, 0.62 + (i % 2) * 0.24, LEAF[i % 2]!);
  for (let i = 0; i < 5; i++) frond(s, [top[0], top[1] + 0.15, top[2]], i * 72 + 15, 2.5, 0.2, LEAF[i % 2 ? 1 : 3]!);
  for (let i = 0; i < 4; i++) s.add(G.ball(10), { at: [top[0] + Math.sin(i * 1.57) * 0.36, top[1] - 0.28, top[2] + Math.cos(i * 1.57) * 0.36], scale: 0.46, color: "#7a4a24" });
  return s.geometry();
}

/** Round trees and bushes: soft heaps with bright leaves on top. */
export function heap(trunk: boolean): BufferGeometry {
  const s = new Sculpt(), base = trunk ? 3.6 : 0.5;
  if (trunk) {
    s.add(noodle([[0, 0, 0], [0.1, 1.2, 0], [-0.1, 2.4, 0], [0, 3.4, 0]], (t) => 0.42 - t * 0.14, 12, 9), { color: WOOD2 });
    s.add(noodle([[0, 1.9, 0], [0.7, 2.7, 0.2], [1.1, 3.4, 0.2]], (t) => 0.2 - t * 0.08, 8, 7), { color: WOOD2 });
  }
  const lumps: [number, number, number, number][] = trunk ? [[0, 1.1, 0, 1.7], [1.35, 0.5, 0.3, 1.2], [-1.3, 0.6, 0.2, 1.25], [0.2, 0.35, 1.2, 1.15], [-0.1, 0.5, -1.2, 1.2]] : [[0, 0.2, 0, 1], [0.8, 0, 0.2, 0.7], [-0.8, 0.05, 0.1, 0.75], [0.1, 0, 0.6, 0.7]];
  lumps.forEach(([x, y, z, r], i) => {
    s.add(G.ball(14), { at: [x, base + y, z], scale: r * 1.86, color: "#357d1a" });
    for (let k = 0; k < 44; k++) {
      const up = 1 - (2 * (k + 0.5)) / 44, a = k * 2.39996 + i, flat = Math.sqrt(1 - up * up);
      if (up < -0.6) continue;
      s.add(G.ball(6), { at: [x + Math.cos(a) * flat * r, base + y + up * r, z + Math.sin(a) * flat * r], rot: [up * 50, (-a * 180) / Math.PI + 90, 0], scale: [0.56 * r ** 0.5, 0.4 * r ** 0.5, 0.2], color: up > 0.55 ? LEAF[3]! : up > 0.1 ? LEAF[1]! : LEAF[0]! });
    }
  });
  if (!trunk) for (let i = 0; i < 9; i++) s.add(G.ball(7), { at: [Math.sin(i * 2.4) * 1.0, base + 0.55 + (i % 3) * 0.18, Math.cos(i * 2.4) * 0.8], scale: [0.26, 0.26, 0.26], color: ["#ff4f9e", "#ffd12e", "#ffffff"][i % 3]! });
  return s.geometry();
}

/** Barrier with a cloth, as on the key picture. */
export function fence(color: 0 | 1): BufferGeometry {
  const s = new Sculpt();
  for (const y of [0.16, 1.16]) s.add(G.rod(0.5, 0.5, 8), { at: [0, y, 0], rot: [0, 0, 90], scale: [0.1, 2.36, 0.1], color: STEEL, metal: 1 });
  for (const x of [-1.17, 1.17]) s.add(G.rod(0.5, 0.5, 8), { at: [x, 0.62, 0], scale: [0.11, 1.24, 0.11], color: STEEL, metal: 1 }).add(G.ball(8), { at: [x, 1.28, 0], scale: 0.2, color: GOLD });
  for (let i = 0; i < 8; i++) s.add(G.box(0.03, 0.27, 0.84 - (i % 2) * 0.06, 0.09), { at: [(i - 3.5) * 0.265, 0.7 - (i % 2) * 0.03, 0.02 * (i % 2 ? 1 : -1)], color: color ? GOLD : PURPLE });
  s.add(G.box(0.02, 2.12, 0.12, 0.13), { at: [0, 0.42, 0], color: color ? CORAL : GOLD });
  return s.geometry();
}

export function lamp(): BufferGeometry {
  const s = new Sculpt(), dark = "#3b3566";
  s.add(lathe([[0.5, 0], [0.5, 0.3], [0.26, 0.5], [0.2, 0.9], [0.1, 1.1]], 12, true), { color: dark }).add(G.rod(0.4, 0.5, 8), { at: [0, 2.9, 0], scale: [0.22, 3.8, 0.22], color: dark });
  s.add(noodle([[0, 4.7, 0], [0.1, 5.1, 0], [0.5, 5.3, 0], [0.8, 5.05, 0]], 0.07, 12, 7), { color: dark });
  s.add(G.rod(0.5, 0.32, 6), { at: [0.8, 4.5, 0], scale: [0.62, 0.7, 0.62], color: "#ffe28a", glow: 0.8 }).add(G.cone(6), { at: [0.8, 5.0, 0], scale: [0.86, 0.36, 0.86], color: dark });
  return s.geometry();
}

/** A market cart full of fruit, and a pile of barrels and crates. */
export function cart(): BufferGeometry {
  const s = new Sculpt();
  s.add(G.box(0.08, 3.5, 0.75, 1.6), { at: [0, 0.95, 0], color: TEAL }).add(G.box(0.06, 3.7, 0.18, 1.8), { at: [0, 1.38, 0], color: WOOD });
  for (const x of [-1, 0, 1]) s.add(G.box(0.05, 0.9, 0.5, 0.06), { at: [x * 1.12, 0.95, 0.82], color: x ? CREAM : GOLD }).add(G.box(0.05, 0.9, 0.5, 0.06), { at: [x * 1.12, 0.95, -0.82], color: x ? CREAM : GOLD });
  for (const x of [-1.05, 1.05]) for (const z of [-0.92, 0.92]) {
    s.add(G.ring(0.08), { at: [x, 0.55, z], scale: [1.1, 1.1, 1.4], color: WOOD2 }).add(G.ball(8), { at: [x, 0.55, z], scale: [0.26, 0.26, 0.24], color: GOLD });
    for (let i = 0; i < 4; i++) s.add(G.rod(0.5, 0.5, 6), { at: [x, 0.55, z], rot: [0, 0, i * 45], scale: [0.09, 0.95, 0.09], color: WOOD });
  }
  const fruit = ["#ff7a1f", "#ffcf2e", "#ec2f3f", "#7cc92a", "#ff4f9e"];
  for (let i = 0; i < 46; i++) s.add(G.ball(9), { at: [((i % 12) - 5.5) * 0.28, 1.55 + ((i * 5) % 3) * 0.11, (Math.floor(i / 12) - 1.5) * 0.36], scale: 0.34, color: fruit[Math.floor(((i % 12) / 12) * 5)]! });
  for (const x of [-1.6, 1.6]) for (const z of [-0.7, 0.7]) s.add(G.rod(0.5, 0.5, 8), { at: [x, 2.1, z], scale: [0.1, 1.6, 0.1], color: WOOD2 });
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.43, color = i % 2 ? CREAM : PURPLE;
    for (const side of [-1, 1]) s.add(G.box(0.04, 0.43, 0.1, 1.15), { at: [x, 3.1, side * 0.5], rot: [side * 22, 0, 0], color }).add(G.rod(0.5, 0.5, 12), { at: [x, 2.82, side * 1.02], rot: [90, 0, 0], scale: [0.43, 0.1, 0.43], color });
  }
  return s.geometry();
}
export function barrels(): BufferGeometry {
  const s = new Sculpt();
  const barrel = (x: number, y: number, z: number, m = matrixOf([x, y, z])) => {
    s.add(lathe([[0.4, -0.55], [0.5, -0.25], [0.53, 0], [0.5, 0.25], [0.4, 0.55]], 16, true), { color: WOOD }, m).add(G.rod(0.5, 0.5, 16), { at: [0, 0.54, 0], scale: [0.78, 0.04, 0.78], color: "#b8743c" }, m);
    for (const k of [-0.34, 0.34]) s.add(G.ring(0.05), { at: [0, k, 0], rot: [90, 0, 0], scale: [1.08, 1.08, 1], color: STEEL, metal: 1 }, m);
  };
  const crate = (x: number, y: number, z: number, size: number, turn: number) => {
    const m = matrixOf([x, y, z], [0, turn, 0], size);
    s.add(G.box(0.04), { color: "#c98a4a" }, m);
    for (const a of [0, 90, 180, 270]) {
      const f = m.clone().multiply(matrixOf([0, 0, 0], [0, a, 0]));
      for (const k of [-0.42, 0.42]) s.add(G.box(0.02, 1.04, 0.18, 0.1), { at: [0, k, 0.5], color: WOOD2 }, f).add(G.box(0.02, 0.18, 1.04, 0.1), { at: [k, 0, 0.5], color: WOOD2 }, f);
      s.add(G.box(0.02, 0.16, 1.1, 0.07), { at: [0, 0, 0.5], rot: [0, 0, 45], color: WOOD }, f);
    }
  };
  barrel(-0.62, 0.56, 0.2);
  barrel(0.25, 0.56, 0.78);
  crate(0.45, 0.56, -0.35, 1.1, 18);
  crate(-0.45, 0.45, -0.75, 0.9, -24);
  crate(0.2, 1.58, -0.1, 0.92, 42);
  barrel(-0.55, 1.68, 0.1);
  for (let i = 0; i < 7; i++) s.add(G.ball(9), { at: [0.2 + Math.sin(i * 0.9) * 0.26, 2.12, -0.1 + Math.cos(i * 0.9) * 0.26], scale: 0.32, color: i % 2 ? "#ff7a1f" : "#ffcf2e" });
  return s.geometry();
}

/** The big screen: a wooden frame on steel legs, four horns, lamps and ribbons. */
export function stage(): Sculpt {
  const s = new Sculpt(), { y, z, wide, tall } = SCREEN, half = wide / 2, low = y - tall / 2, top = y + tall / 2, back = z - 2.6;
  const beam = (at: V3, size: V3, color: string, rot: V3 = [0, 0, 0]) => s.add(G.box(Math.min(0.16, Math.min(...size) * 0.3), ...size), { at, rot, color });
  beam([0, y, back - 1.6], [wide + 2.4, tall + 2, 1.6], "#5c4a9a");
  for (const x of [-1, 1]) {
    beam([x * (half + 0.95), y, z - 1.1], [2.1, tall + 3.6, 3], x > 0 ? WOOD : WOOD, [0, 0, x * 1.2]);
    for (let i = 0; i < 5; i++) beam([x * (half + 0.95), low - 0.6 + i * (tall / 4) + 0.6, z - 1.1], [2.5, 0.7, 3.4], i % 2 ? GOLD : PURPLE);
    // Lattice legs.
    for (const k of [-1.1, 1.1]) s.add(G.rod(0.5, 0.5, 8), { at: [x * (half - 1.2) + k, low / 2, z - 1.4], scale: [0.42, low, 0.42], color: STEEL, metal: 1 });
    for (let i = 0; i < 4; i++) s.add(G.rod(0.5, 0.5, 6), { at: [x * (half - 1.2), 1.2 + i * 1.75, z - 1.4], rot: [0, 0, i % 2 ? 52 : -52], scale: [0.24, 2.8, 0.24], color: STEEL, metal: 1 });
    // Horns that never needed a power socket to be loud.
    for (const [hx, hy, size, tilt] of [[half + 2.6, top + 1.2, 2.5, 14], [half + 3.2, low + 2.6, 1.9, -6]] as const) {
      const m = matrixOf([x * hx, hy, z + 0.4], [84 + tilt, x * 14, 0], size);
      s.add(lathe([[0.16, -0.7], [0.2, -0.2], [0.34, 0.2], [0.8, 0.72], [1.02, 0.86], [1.05, 0.95], [0.96, 0.95], [0.72, 0.74], [0.24, 0.2], [0.001, 0.1]], 26), { color: CORAL }, m);
      s.add(lathe([[1.0, 0.84], [1.1, 0.92], [1.0, 1.0]], 26), { color: CREAM }, m).add(G.rod(0.5, 0.5, 14), { at: [0, -0.72, 0], scale: [0.7, 0.5, 0.7], color: "#54407f" }, m).add(G.ball(12), { at: [0, 0.3, 0], scale: 0.4, color: GOLD }, m);
    }
  }
  beam([0, top + 1.05, z - 1.1], [wide + 3.4, 2, 3.2], WOOD);
  beam([0, low - 0.85, z - 1.1], [wide + 3.4, 1.6, 3.2], WOOD);
  beam([0, low - 0.85, z + 0.4], [wide + 2.2, 0.5, 0.5], GOLD);
  for (let i = 0; i < 20; i++) for (const h of [top + 1.05, low - 0.2]) s.add(G.ball(10), { at: [(i - 9.5) * 1.42, h, z + 0.62], scale: h > y ? 0.62 : 0.46, color: i % 2 ? "#fff0b8" : "#ffd35c", glow: 1 });
  // A sign over the screen in the shape of the grin.
  s.add(cutout((p) => { p.moveTo(-5.2, 0.9); p.bezierCurveTo(-3, 1.5, -1, 2.3, 0, 1.7); p.bezierCurveTo(1, 2.3, 3, 1.5, 5.2, 0.9); p.bezierCurveTo(4, -1.7, 1.8, -2.3, 0, -2.3); p.bezierCurveTo(-1.8, -2.3, -4, -1.7, -5.2, 0.9); }, 1.2, 0.3), { at: [0, top + 4, z - 0.8], color: RED, gloss: 1 });
  for (let i = 0; i < 8; i++) for (const k of [0, 1]) {
    const x = (i - 3.5) * 0.92, tallTooth = (k ? 0.72 : 0.95) * (1 - Math.abs(i - 3.5) * 0.12);
    s.add(G.box(0.1, 0.86, tallTooth, 0.5), { at: [x, top + 4 + (k ? -0.72 : 0.36) + Math.abs(i - 3.5) * 0.07, z + 0.02], color: "#ffffff", gloss: 1 });
  }
  for (const x of [-1, 1]) beam([x * 2.6, top + 2.1, z - 0.8], [0.4, 1.6, 0.4], STEEL);
  return s;
}

/** Ribbons of little flags between two points. */
export function bunting(s: Sculpt, a: V3, b: V3, sag: number, first = 0): void {
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
  s.add(noodle([at(0), at(0.25), at(0.5), at(0.75), at(1)], 0.035, 18, 4), { color: CREAM });
  const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.05), turn = (Math.atan2(-(b[2] - a[2]), b[0] - a[0]) * 180) / Math.PI, colors = [PURPLE, GOLD, CORAL, TEAL, "#ff5fa8"];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = at((i + 0.5) / n);
    s.add(G.cone(3), { at: [x, y - 0.42, z], rot: [180, turn + 30, 0], scale: [0.86, 0.86, 0.12], color: colors[(i + first) % 5]! });
  }
}

export function balloons(): BufferGeometry {
  const s = new Sculpt(), colors = [CORAL, PURPLE, GOLD, TEAL, "#ff5fa8", RED];
  for (let i = 0; i < 6; i++) {
    const x = Math.sin(i * 2.4) * 0.7, y = 3 + (i % 3) * 0.75, z = Math.cos(i * 2.4) * 0.6;
    s.add(G.ball(14), { at: [x, y, z], scale: [0.86, 1.04, 0.86], color: colors[i]!, gloss: 1 }).add(noodle([[0, 0, 0], [x * 0.3, 1.2, z * 0.3], [x, y - 0.5, z]], 0.018, 8, 4), { color: CREAM });
  }
  return s.geometry();
}

/** Things far away: lighthouse, sailing boats, balloons in the sky, rocks in the sea. */
export function far(height: (x: number, z: number) => number): Sculpt {
  const s = new Sculpt(), spot = (deg: number, r: number): [number, number] => [Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r];
  const [lx, lz] = spot(-117, 88), ly = height(lx, lz) - 0.6;
  for (let i = 0; i < 6; i++) s.add(G.rod(0.46, 0.5, 20), { at: [lx, ly + 1.7 + i * 3.3, lz], scale: [6 - i * 0.55, 3.35, 6 - i * 0.55], color: i % 2 ? RED : CREAM });
  s.add(G.rod(0.5, 0.5, 20), { at: [lx, ly + 20.4, lz], scale: [4.6, 0.6, 4.6], color: STEEL }).add(G.rod(0.5, 0.5, 14), { at: [lx, ly + 21.9, lz], scale: [2.4, 2.4, 2.4], color: "#fff0b0", glow: 1 }).add(G.cone(16), { at: [lx, ly + 24.2, lz], scale: [3.8, 2.4, 3.8], color: RED });
  for (const [a, r, size, color] of [[138, 118, 1, CREAM], [128, 165, 1.4, CORAL], [-139, 126, 1.1, GOLD], [-128, 175, 1.5, CREAM], [150, 190, 1.6, "#ff5fa8"], [-151, 200, 1.6, CREAM]] as const) {
    const [x, z] = spot(a, r), m = matrixOf([x, -0.7, z], [0, a + 60, 4], size);
    s.add(G.ball(14), { at: [0, 0.4, 0], scale: [7, 2.2, 2.6], color: WOOD }, m).add(G.box(0.1, 6.4, 0.3, 2.3), { at: [0, 1, 0], color: CREAM }, m).add(G.rod(0.5, 0.5, 8), { at: [0, 5, 0], scale: [0.24, 9, 0.24], color: WOOD2 }, m);
    s.add(cutout((p) => { p.moveTo(0.3, 0); p.quadraticCurveTo(4, 1.2, 4.6, 0.3); p.quadraticCurveTo(3.4, 4.6, 0.3, 7.6); p.closePath(); }, 0.24, 0.06), { at: [0, 1.6, 0], color }, m).add(cutout((p) => { p.moveTo(-0.3, 0.4); p.quadraticCurveTo(-2.2, 1.4, -3, 0.5); p.quadraticCurveTo(-1.8, 4, -0.3, 6.4); p.closePath(); }, 0.2, 0.06), { at: [0, 1.6, 0], color: CREAM }, m);
  }
  for (const [a, r, y, size, c1, c2] of [[152, 105, 44, 1.2, CORAL, CREAM], [-146, 120, 55, 1.4, PURPLE, GOLD], [96, 120, 48, 1.2, TEAL, CREAM], [-70, 130, 58, 1.3, "#ff5fa8", CREAM], [12, 130, 52, 1.3, GOLD, CORAL]] as const) {
    const [x, z] = spot(a, r), m = matrixOf([x, y, z], [0, a, 0], size);
    for (let i = 0; i < 12; i++) {
      const g = lathe([[0.9, -5.2], [2.2, -3.6], [4.2, -0.6], [4.7, 1.6], [3.9, 3.8], [2, 5.1], [0.001, 5.5]], 3), p = g.getAttribute("position");
      for (let v = 0; v < p.count; v++) {
        const d = Math.hypot(p.getX(v), p.getZ(v)), q = Math.atan2(p.getX(v), p.getZ(v)), b = ((q < -1e-4 ? q + Math.PI * 2 : q) / 12) + (i * Math.PI) / 6;
        p.setXYZ(v, Math.sin(b) * d, p.getY(v), Math.cos(b) * d);
      }
      g.computeVertexNormals();
      s.add(g, { color: i % 2 ? c1 : c2 }, m);
    }
    s.add(G.box(0.2, 1.8, 1.5, 1.8), { at: [0, -7.6, 0], color: WOOD }, m);
    for (const px of [-0.8, 0.8]) for (const pz of [-0.8, 0.8]) s.add(G.rod(0.5, 0.5, 5), { at: [px, -6.1, pz], scale: [0.1, 2, 0.1], color: WOOD2 }, m);
  }
  for (const [a, r, size] of [[142, 92, 5], [146, 98, 3.4], [-144, 94, 4.6], [-137, 104, 6], [133, 110, 6]] as const) {
    const [x, z] = spot(a, r);
    s.add(G.gem(1), { at: [x, -0.5, z], rot: [a, a * 2, 0], scale: [size, size * 1.3, size], color: STONE });
  }
  return s;
}
