import { BoxGeometry, BufferAttribute, BufferGeometry, TorusGeometry, type Matrix4 } from "three";
import type { Body } from "../../../actors/body";
import type { Clay } from "../../../gfx/clay";
import { matter } from "../../../gfx/matter";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { lathe, matrixOf, noodle, poly, type PieceOptions, type V3 } from "../../../gfx/sculpt";
import { Bricks } from "../bricks";

/** Same places as the old brick knight, plus a jaw that drops when he talks. */
const JOINTS: Clay["joints"] = ([
  ["hips", null, [0, 3.55, 0]], ["torso", "hips", [0, 0.2, 0]], ["head", "torso", [0, 1.44, 0.08]], ["jaw", "head", [0, 0.16, 0.24]], ["cape", "torso", [0, 1.42, -0.62]],
  ["armL", "torso", [-1.12, 1.12, 0]], ["armR", "torso", [1.12, 1.12, 0]], ["padL", "armL", [-0.06, 0.12, 0]], ["padR", "armR", [0.06, 0.12, 0]],
  ["foreL", "armL", [-0.02, -0.92, 0]], ["foreR", "armR", [0.02, -0.92, 0]], ["shield", "foreL", [-0.3, -0.9, 0.3]], ["sword", "foreR", [0, -1.04, 0.06]],
  ["legL", null, [-0.44, 3.05, 0]], ["legR", null, [0.44, 3.05, 0]], ["shinL", "legL", [0, -1.05, 0.03]], ["shinR", "legR", [0, -1.05, 0.03]], ["footL", "shinL", [0, -1.64, 0]], ["footR", "shinR", [0, -1.64, 0]],
] as [string, string | null, V3][]).map(([name, parent, at]) => ({ name, parent, at }));

// Taxi paint, two steels, rubber, and the teal of the cape in the painting.
const TAXI = "#ffb31a", AMBER = "#f28c12", STEEL = "#aab3c6", GUN = "#5d667c", DARK = "#2d3142", RUBBER = "#24262f", INK = "#1b1a26";
const WHITE = "#fff8ec", RED = "#e8322f", GLOW = "#ffc928", GLASS = "#8fdcff", TEAL = "#1d97a0", DEEP = "#126b74", RUST = "#b8532a", TONGUE = "#ff7393", MAW = "#561226";
const TAU = Math.PI * 2;
/** Small flat details are plain blocks: a rounded one costs fifty times the triangles and nobody sees the rounding. */
const BLOCK = new BoxGeometry(1, 1, 1);
const tile = (b: Bricks, joint: string, at: V3, scale: V3, color: string, o: { rot?: V3; gloss?: number } = {}, m?: Matrix4) => void b.at(joint).add(BLOCK, { gloss: 0.5, ...o, at, scale, color }, m);
/** Rounded blocks with two steps on each edge instead of three: half the triangles, the same outline. */
const rounded = new Map<string, BufferGeometry>();
function box(b: Bricks, joint: string, at: V3, [w, h, d]: V3, color: string, o: Omit<PieceOptions, "at" | "color" | "scale"> & { r?: number } = {}, m?: Matrix4): Bricks {
  const { r = Math.min(w, h, d) * 0.16, ...rest } = o, key = `${w} ${h} ${d} ${r}`;
  let g = rounded.get(key);
  if (!g) rounded.set(key, (g = new RoundedBoxGeometry(w, h, d, 2, r)));
  b.at(joint).add(g, { gloss: 0.5, ...rest, at, color }, m);
  return b;
}
const both = (make: (s: "L" | "R", x: 1 | -1) => void) => {
  make("L", -1);
  make("R", 1);
};

/** Black and white squares laid around a drum, like the stripe on a cab. */
function checkerRing(b: Bricks, joint: string, y: number, r: number, n: number, rows: number, at: V3 = [0, 0, 0], m?: Matrix4): void {
  const w = (TAU * r) / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
    const a = (i / n) * TAU;
    tile(b, joint, [at[0] + Math.sin(a) * r, at[1] + y + (k - (rows - 1) / 2) * w, at[2] + Math.cos(a) * r], [w * 1.01, w * 1.01, 0.05], (i + k) % 2 ? INK : WHITE, { rot: [0, (a * 180) / Math.PI, 0], gloss: 0.6 }, m);
  }
}

/** A flat field of squares on a face pointing along +Z. */
function checkerGrid(b: Bricks, joint: string, at: V3, cols: number, rows: number, size: number, m?: Matrix4, dark = INK, light = WHITE): void {
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) tile(b, joint, [at[0] + (i - (cols - 1) / 2) * size, at[1] + (k - (rows - 1) / 2) * size, at[2]], [size * 1.01, size * 1.01, 0.04], (i + k) % 2 ? dark : light, { gloss: 0.6 }, m);
}

/** Helmet, headlight eyes, a grille for a mouth. The taxi sign is the crest. */
function head(b: Bricks): void {
  const H = "head";
  box(b, H, [0, 0.5, 0.04], [1.32, 0.7, 1.12], TAXI, { r: 0.28, gloss: 0.75 });
  // The helm: a dark dome behind a cage of bars.
  b.at(H).add(lathe(Array.from({ length: 10 }, (_, i) => [0.64 * Math.cos((i / 9) * Math.PI * 0.5), 0.64 * Math.sin((i / 9) * Math.PI * 0.5)] as [number, number]), 36), { at: [0, 0.74, -0.02], color: DARK, gloss: 0.5 });
  b.at(H).add(new TorusGeometry(0.66, 0.065, 10, 40), { at: [0, 0.76, -0.02], rot: [90, 0, 0], color: STEEL, metal: 1, gloss: 0.8 });
  b.at(H).add(new TorusGeometry(0.545, 0.04, 8, 40), { at: [0, 0.74 + 0.367, -0.02], rot: [90, 0, 0], color: STEEL, metal: 1, gloss: 0.8 });
  for (let i = -3; i <= 3; i++) b.at(H).add(new TorusGeometry(0.655, 0.042, 8, 24, Math.PI / 2), { at: [0, 0.74, -0.02], rot: [0, i * 15.5 - 90, 0], color: STEEL, metal: 1, gloss: 0.8 });
  // Brows: one heavy bar bent into a scowl.
  b.at(H).add(noodle([[-0.58, 0.9, 0.44], [-0.3, 0.84, 0.6], [-0.06, 0.7, 0.67], [0.06, 0.7, 0.67], [0.3, 0.84, 0.6], [0.58, 0.9, 0.44]], (t) => 0.085 - 0.02 * Math.abs(t - 0.5), 30, 12), { color: STEEL, metal: 1, gloss: 0.8 });
  both((_, x) => {
    const e: V3 = [x * 0.29, 0.62, 0.6];
    b.rod(H, [e[0], e[1], e[2] - 0.02], [0.4, 0.1, 0.4], INK, { rot: [90, 0, 0], seg: 28 });
    b.at(H).add(new TorusGeometry(0.19, 0.045, 10, 30), { at: e, color: STEEL, metal: 1, gloss: 0.9 });
    b.ball(H, [e[0], e[1], e[2] + 0.01], [0.36, 0.36, 0.16], WHITE, { gloss: 1 });
    b.ball(H, [e[0] - x * 0.02, e[1] - 0.01, e[2] + 0.06], [0.22, 0.22, 0.09], GLOW, { glow: 0.85, gloss: 1 });
    b.ball(H, [e[0] - x * 0.025, e[1] - 0.015, e[2] + 0.1], [0.09, 0.11, 0.04], INK, { gloss: 1 });
    b.ball(H, [e[0] + x * 0.05, e[1] + 0.05, e[2] + 0.12], 0.045, WHITE, { glow: 1 });
    // A steel lid slanted down to the nose, so the lights glare.
    box(b, H, [e[0] + x * 0.01, e[1] + 0.14, e[2] + 0.06], [0.42, 0.13, 0.12], GUN, { rot: [0, 0, x * -16], r: 0.05, metal: 1, gloss: 0.8 });
    // Pipes curl round the corners of the mouth like tusks.
    b.at(H).add(noodle([[x * 0.6, 0.36, 0.3], [x * 0.72, 0.16, 0.46], [x * 0.68, -0.06, 0.62], [x * 0.52, -0.14, 0.7]], 0.065, 20, 10), { color: STEEL, metal: 1, gloss: 0.8 });
    b.rod(H, [x * 0.6, 0.36, 0.3], [0.17, 0.08, 0.17], GUN, { rot: [0, 0, 90] });
    for (const [y, z] of [[0.3, -0.25], [0.55, -0.1]] as const) b.rod(H, [x * 0.66, y, z], [0.1, 0.04, 0.1], STEEL, { rot: [0, 0, 90], metal: 1 });
  });
  // The grille. Upper teeth hang from the bumper, the lower ones ride on the jaw.
  box(b, H, [0, 0.06, 0.38], [0.98, 0.78, 0.4], MAW, { r: 0.1, gloss: 0.3 });
  b.at(H).add(noodle([[-0.5, -0.02, 0.66], [-0.52, 0.3, 0.66], [-0.4, 0.46, 0.68], [0, 0.48, 0.7], [0.4, 0.46, 0.68], [0.52, 0.3, 0.66], [0.5, -0.02, 0.66]], 0.07, 36, 12), { color: STEEL, metal: 1, gloss: 0.85 });
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.122, long = 0.2 + (i % 2) * 0.04 - Math.abs(i - 3) * 0.015;
    box(b, H, [x, 0.42 - long / 2, 0.64], [0.085, long, 0.07], "#e7ebf2", { r: 0.03, metal: 1, gloss: 0.9 });
  }
  const J: V3 = [0, 0.16, 0.24], jaw = (p: V3): V3 => [p[0] - J[0], p[1] - J[1], p[2] - J[2]];
  box(b, "jaw", jaw([0, -0.08, 0.1]), [1.24, 0.34, 1.0], TAXI, { r: 0.16, gloss: 0.75 });
  b.at("jaw").add(noodle(([[-0.5, -0.02, 0.66], [-0.42, -0.14, 0.7], [0, -0.17, 0.72], [0.42, -0.14, 0.7], [0.5, -0.02, 0.66]] as V3[]).map(jaw), 0.075, 24, 12), { color: STEEL, metal: 1, gloss: 0.85 });
  for (let i = 0; i < 5; i++) box(b, "jaw", jaw([(i - 2) * 0.17, -0.02, 0.63]), [0.09, 0.14, 0.07], "#e7ebf2", { r: 0.03, metal: 1, gloss: 0.9 });
  b.ball("jaw", jaw([0, 0.02, 0.48]), [0.5, 0.14, 0.34], TONGUE, { gloss: 0.8 });
  box(b, "jaw", jaw([0, -0.22, 0.6]), [0.3, 0.06, 0.08], RUST, { r: 0.02 });
  // Crest: the roof sign, lit from inside.
  b.rod(H, [0, 1.39, -0.02], [0.14, 0.14, 0.14], GUN, { metal: 1 });
  box(b, H, [0, 1.6, -0.02], [0.86, 0.34, 0.36], TAXI, { r: 0.1, glow: 0.25, gloss: 0.8 }); box(b, H, [0, 1.44, -0.02], [0.92, 0.06, 0.4], DARK, { r: 0.02 });
  for (const z of [1, -1]) checkerGrid(b, H, [0, 1.6, -0.02 + z * 0.181], 9, 2, 0.085, z < 0 ? matrixOf([0, 0, -0.04], [0, 180, 0]) : undefined, INK, TAXI);
  for (const [x, y, z, s] of [[-0.48, 0.2, 0.4, 0.16], [0.52, 0.66, 0.36, 0.12], [0.3, 0.12, -0.5, 0.2]] as const) b.ball(H, [x, y, z], [s, s * 0.8, 0.06], RUST, { rot: [0, (Math.atan2(x, z) * 180) / Math.PI, 0] });
}

/** The cab itself: bonnet on the chest, checker belly, trunk and tail lights on the back. */
function torso(b: Bricks): void {
  const T = "torso";
  box(b, T, [0, 0.86, 0], [1.66, 1.14, 1.06], TAXI, { r: 0.36, gloss: 0.75 });
  box(b, T, [0, 0.3, 0], [1.46, 0.52, 0.94], DARK, { r: 0.18 });
  checkerRing(b, T, 0.32, 0.5, 26, 2, [0, 0, 0], matrixOf([0, 0, 0], [0, 0, 0], [1.5, 1, 0.98]));
  box(b, T, [0, 1.0, 0.48], [1.12, 0.58, 0.14], AMBER, { r: 0.07, gloss: 0.8 }).rod(T, [0, 1.0, 0.56], [0.06, 0.54, 0.06], TAXI);
  both((_, x) => {
    b.rod(T, [x * 0.45, 0.66, 0.53], [0.24, 0.08, 0.24], WHITE, { rot: [90, 0, 0], glow: 0.7 }).at(T).add(new TorusGeometry(0.12, 0.025, 8, 22), { at: [x * 0.45, 0.66, 0.57], color: STEEL, metal: 1 });
    b.ball(T, [x * 0.86, 1.08, 0], 0.62, GUN, { metal: 1, gloss: 0.6 });
    b.rod(T, [x * 0.5, 0.98, -0.55], [0.26, 0.08, 0.26], RED, { rot: [90, 0, 0], glow: 0.6 });
    for (let i = 0; i < 3; i++) b.rod(T, [x * (0.32 + i * 0.12), 0.66, 0.5], [0.04, 0.02, 0.04], GUN, { rot: [90, 0, 0] });
  });
  b.at(T).add(lathe([[0.42, 1.3], [0.5, 1.38], [0.47, 1.48], [0.38, 1.5]], 32), { color: GUN, metal: 1, gloss: 0.6 });
  box(b, T, [0, 0.98, -0.52], [1.08, 0.42, 0.1], AMBER, { r: 0.05 }); box(b, T, [0, 0.7, -0.53], [0.5, 0.2, 0.05], WHITE, { r: 0.02 }); box(b, T, [0, 0.76, -0.56], [0.44, 0.04, 0.02], "#2f7fe0");
  b.rod(T, [0.62, 0.55, -0.56], [0.16, 0.5, 0.16], STEEL, { rot: [16, 0, 0], metal: 1 }).rod(T, [0.62, 0.32, -0.63], [0.18, 0.06, 0.18], DARK, { rot: [16, 0, 0] });
  // The cape hangs from a bar across the shoulders.
  b.rod(T, [0, 1.38, -0.55], [0.12, 1.2, 0.12], GUN, { rot: [0, 0, 90], metal: 1 });
  both((_, x) => b.rod(T, [x * 0.6, 1.38, -0.55], [0.26, 0.1, 0.26], TAXI, { rot: [90, 0, 0] }));
  for (const [x, y, z, s] of [[-0.55, 1.18, 0.48, 0.2], [0.68, 0.6, 0.38, 0.14], [-0.3, 1.25, -0.5, 0.22]] as const) b.ball(T, [x, y, z], [s, s * 0.75, 0.07], RUST, { rot: [0, (Math.atan2(x, z) * 180) / Math.PI, 0] });
}

function hips(b: Bricks): void {
  const P = "hips";
  box(b, P, [0, 0.02, 0], [1.34, 0.4, 0.92], DARK, { r: 0.16 }); box(b, P, [0, 0.14, 0], [1.44, 0.14, 1.0], GUN, { r: 0.06, metal: 1 });
  box(b, P, [0, 0.12, 0.52], [0.62, 0.3, 0.08], WHITE, { r: 0.04 }); box(b, P, [0, 0.21, 0.565], [0.54, 0.06, 0.02], "#2f7fe0", { r: 0.01 });
  for (let i = 0; i < 4; i++) tile(b, P, [(i - 1.5) * 0.12, 0.08, 0.565], [0.07, 0.11, 0.02], INK);
  both((_, x) => {
    for (const z of [1, -1]) {
      box(b, P, [x * 0.38, -0.22, z * 0.44], [0.5, 0.5, 0.12], TAXI, { rot: [z * -8, 0, 0], r: 0.08, gloss: 0.75 });
      box(b, P, [x * 0.38, -0.4, z * 0.475], [0.5, 0.09, 0.08], INK, { rot: [z * -8, 0, 0], r: 0.02 });
    }
  });
}

/** A fist closed round a tunnel that runs along Z, so the grip of a sword fits through it. */
function fist(b: Bricks, joint: string, x: number, at: V3): void {
  const [cx, cy, cz] = at;
  box(b, joint, [cx + x * 0.04, cy + 0.17, cz], [0.42, 0.3, 0.5], STEEL, { r: 0.13, metal: 1, gloss: 0.7 });
  for (let i = 0; i < 4; i++) {
    const z = cz + (i - 1.5) * 0.118, r = i === 3 ? 0.06 : 0.068;
    b.at(joint).add(new TorusGeometry(0.15, r, 10, 18, 4.7), { at: [cx, cy, z], rot: [0, 0, 135], color: STEEL, metal: 1, gloss: 0.7 });
    b.ball(joint, [cx + x * 0.16, cy - 0.08, z], 0.15, STEEL, { metal: 1, gloss: 0.7 });
  }
  b.at(joint).add(noodle([[cx - x * 0.18, cy + 0.16, cz + 0.12], [cx - x * 0.22, cy + 0.0, cz + 0.22], [cx - x * 0.1, cy - 0.12, cz + 0.27]], 0.075, 12, 10), { color: STEEL, metal: 1, gloss: 0.7 });
  b.rod(joint, [cx, cy + 0.34, cz], [0.42, 0.1, 0.42], GUN, { metal: 1 });
}

function arms(b: Bricks): void {
  both((s, x) => {
    const A = `arm${s}`, F = `fore${s}`, P = `pad${s}`;
    b.ball(A, [0, 0, 0], 0.62, GUN, { metal: 1, gloss: 0.6 });
    b.rod(A, [0, -0.45, 0], [0.48, 0.72, 0.48], STEEL, { metal: 1, gloss: 0.6 });
    for (const y of [-0.28, -0.62]) b.at(A).add(new TorusGeometry(0.25, 0.035, 8, 26), { at: [0, y, 0], rot: [90, 0, 0], color: GUN, metal: 1 });
    // Shoulder pads are worn tires on steel hubs.
    const turn = matrixOf([x * 0.12, 0.34, 0], [0, x * -38, 0]), tire = turn.clone().multiply(matrixOf([0, 0, 0], [0, 0, 90]));
    b.at(P).add(lathe([[0.36, -0.24], [0.52, -0.27], [0.62, -0.2], [0.66, 0], [0.62, 0.2], [0.52, 0.27], [0.36, 0.24], [0.34, 0], [0.36, -0.24]], 40), { color: RUBBER, gloss: 0.25 }, tire);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      tile(b, P, [0, Math.cos(a) * 0.645, Math.sin(a) * 0.645], [0.44, 0.15, 0.07], "#1a1b22", { rot: [(a * 180) / Math.PI - 90, 0, 0] }, turn);
    }
    b.rod(P, [x * 0.02, 0, 0], [0.74, 0.3, 0.74], STEEL, { rot: [0, 0, 90], metal: 1, gloss: 0.85, seg: 30 }, turn).rod(P, [x * 0.15, 0, 0], [0.56, 0.08, 0.56], GUN, { rot: [0, 0, 90], metal: 1, seg: 30 }, turn);
    b.rod(P, [x * 0.22, 0, 0], [0.24, 0.08, 0.24], RED, { rot: [0, 0, 90] }, turn);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      b.rod(P, [x * 0.21, Math.cos(a) * 0.2, Math.sin(a) * 0.2], [0.06, 0.06, 0.06], GUN, { rot: [0, 0, 90], metal: 1 }, turn);
    }
    // Forearms: orange drums with the cab's stripe.
    b.ball(F, [0, 0, 0], 0.5, GUN, { metal: 1, gloss: 0.6 });
    b.at(F).add(lathe([[0.27, -0.08], [0.36, -0.2], [0.43, -0.42], [0.44, -0.62], [0.4, -0.76], [0.3, -0.8]], 36), { color: TAXI, gloss: 0.75 });
    checkerRing(b, F, -0.36, 0.432, 22, 2);
    b.at(F).add(new TorusGeometry(0.33, 0.05, 10, 30), { at: [0, -0.8, 0], rot: [90, 0, 0], color: STEEL, metal: 1, gloss: 0.8 });
    b.ball(F, [x * 0.3, -0.58, 0.2], [0.12, 0.09, 0.05], RUST, { rot: [0, x * 50, 0] });
    fist(b, F, x, [0, -1.04, 0.06]);
  });
}

function legs(b: Bricks): void {
  both((s, x) => {
    const L = `leg${s}`, S = `shin${s}`, F = `foot${s}`;
    b.ball(L, [0, 0, 0], 0.6, GUN, { metal: 1, gloss: 0.6 });
    b.rod(L, [0, -0.55, 0], [0.5, 0.9, 0.5], STEEL, { metal: 1, gloss: 0.6 });
    box(b, L, [x * 0.04, -0.5, 0.04], [0.76, 0.8, 0.8], TAXI, { r: 0.26, gloss: 0.75 }); box(b, L, [x * 0.04, -0.62, 0.04], [0.78, 0.1, 0.82], INK, { r: 0.04 });
    b.ball(S, [0, 0, 0], 0.5, GUN, { metal: 1, gloss: 0.6 });
    box(b, S, [0, 0.02, 0.27], [0.4, 0.38, 0.14], STEEL, { r: 0.07, metal: 1, gloss: 0.8 }).rod(S, [0, 0.02, 0.35], [0.1, 0.04, 0.1], GUN, { rot: [90, 0, 0], metal: 1 });
    b.at(S).add(lathe([[0.3, -0.22], [0.38, -0.34], [0.44, -0.8], [0.47, -1.14], [0.45, -1.3], [0.36, -1.34]], 36), { color: TAXI, gloss: 0.75 });
    b.at(S).add(new TorusGeometry(0.33, 0.05, 10, 30), { at: [0, -0.26, 0], rot: [90, 0, 0], color: GUN, metal: 1 });
    checkerRing(b, S, -0.55, 0.415, 22, 2);
    for (let i = 0; i < 3; i++) tile(b, S, [0, -0.86 - i * 0.14, 0.45], [0.3, 0.05, 0.04], DARK);
    b.ball(S, [x * 0.38, -1.0, 0.1], [0.06, 0.14, 0.12], RUST, { rot: [0, x * 80, 0] });
    box(b, F, [0, -0.06, 0.14], [0.88, 0.4, 1.18], TAXI, { r: 0.2, gloss: 0.75 });
    b.ball(F, [0, -0.08, 0.6], [0.86, 0.42, 0.52], STEEL, { metal: 1, gloss: 0.8 });
    box(b, F, [0, -0.29, 0.16], [0.96, 0.15, 1.34], RUBBER, { r: 0.06 });
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) tile(b, F, [side * 0.48, -0.29, -0.4 + i * 0.22], [0.04, 0.1, 0.12], "#1a1b22");
    box(b, F, [0, 0.08, -0.42], [0.5, 0.18, 0.08], AMBER, { r: 0.04 });
  });
}

/** A traffic barrier board for a blade, a stop sign for a guard. The blade runs along +Z from the fist. */
function sword(b: Bricks): void {
  const W = "sword";
  b.rod(W, [0, 0, 0], [0.17, 1.12, 0.17], RUBBER, { rot: [90, 0, 0] });
  for (let i = 0; i < 6; i++) b.at(W).add(new TorusGeometry(0.09, 0.02, 6, 16), { at: [0, 0, -0.42 + i * 0.17], color: DARK });
  b.ball(W, [0, 0, -0.6], 0.3, TAXI, { gloss: 0.8 });
  b.rod(W, [0, 0, 0.62], [1.0, 0.07, 1.0], WHITE, { rot: [90, 0, 22.5], seg: 8 }).rod(W, [0, 0, 0.6], [0.9, 0.1, 0.9], RED, { rot: [90, 0, 22.5], seg: 8, gloss: 0.8 });
  box(b, W, [0, 0, 0.55], [0.5, 0.12, 0.02], WHITE, { r: 0.01 }); box(b, W, [0, 0, 0.67], [0.5, 0.12, 0.02], WHITE, { r: 0.01 });
  const from = 0.72, to = 3.7, half = 0.27, deep = 0.12;
  // Dark trim under the stripes gives the board a crisp outline.
  b.at(W).add(poly([[-half - 0.035, from - 0.02], [half + 0.035, from - 0.02], [half + 0.035, to - 0.4], [0, to + 0.06], [-half - 0.035, to - 0.4]], deep - 0.03, 0.02), { rot: [90, 0, 0], color: INK });
  const step = 0.36, slant = 0.22;
  for (let i = 0; from + i * step < to; i++) {
    const z0 = from + i * step, z1 = z0 + step, cut = (z: number, x: number) => Math.min(z + (x > 0 ? slant : 0), to - 0.4 + (half - Math.abs(x)) * 1.5);
    const pts: [number, number][] = [[-half, Math.max(from, cut(z0, -half))], [half, Math.max(from, cut(z0, half))], [half, cut(z1, half)], [-half, cut(z1, -half)]];
    if (pts[3]![1] <= pts[0]![1] + 0.01 && pts[2]![1] <= pts[1]![1] + 0.01) break;
    b.at(W).add(poly(pts, deep, 0.012), { rot: [90, 0, 0], color: i % 2 ? WHITE : RED, gloss: 0.7 });
    box(b, W, [0, 0, z1], [half * 2.1, deep * 0.6, 0.012], INK, { rot: [0, (Math.atan2(slant, half * 2) * 180) / Math.PI, 0] });
  }
  b.at(W).add(poly([[-half, to - 0.4], [half, to - 0.4], [0, to]], deep, 0.012), { rot: [90, 0, 0], color: STEEL, metal: 1, gloss: 0.9 });
  for (const z of [1.2, 2.6]) for (const x of [-0.16, 0.16]) b.rod(W, [x, 0, z], [0.05, deep + 0.03, 0.05], GUN, { metal: 1 });
}

/** A taxi door, window up. */
function shield(b: Bricks): void {
  const S = "shield", m = matrixOf([0, 0, 0], [-12, 0, 0]);
  box(b, S, [0, 0.035, 0.05], [1.64, 0.14, 2.32], DARK, { r: 0.06 }, m); box(b, S, [0, -0.02, 0.05], [1.56, 0.2, 2.24], TAXI, { r: 0.1, gloss: 0.8 }, m);
  box(b, S, [0, -0.1, 0.68], [1.26, 0.06, 0.76], DARK, { r: 0.05 }, m); box(b, S, [0, -0.125, 0.68], [1.12, 0.04, 0.62], GLASS, { r: 0.04, gloss: 1 }, m);
  box(b, S, [-0.12, -0.15, 0.7], [0.08, 0.01, 0.62], "#e8f8ff", { rot: [0, 32, 0], glow: 0.4 }, m); box(b, S, [0.06, -0.15, 0.68], [0.04, 0.01, 0.5], "#e8f8ff", { rot: [0, 32, 0], glow: 0.4 }, m);
  checkerGrid(b, S, [0, 0, 0], 9, 2, 0.17, m.clone().multiply(matrixOf([0, -0.13, -0.19], [90, 0, 0])));
  box(b, S, [0, -0.13, -0.52], [1.5, 0.03, 0.03], AMBER, { r: 0.01 }, m);
  box(b, S, [0.42, -0.15, -0.72], [0.36, 0.08, 0.1], STEEL, { r: 0.04, metal: 1, gloss: 1 }, m).rod(S, [0.68, -0.14, -0.72], [0.06, 0.04, 0.06], INK, {}, m);
  b.ball(S, [-0.46, -0.12, -0.78], [0.34, 0.04, 0.26], RUST, {}, m).ball(S, [0.56, -0.12, 0.2], [0.2, 0.04, 0.14], RUST, {}, m);
  // The inside of the door, which the player sees in every fight.
  box(b, S, [0, 0.11, -0.2], [1.36, 0.06, 1.3], AMBER, { r: 0.08 }, m); box(b, S, [0, 0.15, -0.35], [1.1, 0.04, 0.12], GUN, { r: 0.03, metal: 1 }, m); box(b, S, [-0.3, 0.17, 0.16], [0.3, 0.06, 0.12], STEEL, { r: 0.03, metal: 1 }, m);
  box(b, S, [0, 0.08, 0.68], [1.2, 0.02, 0.68], GLASS, { r: 0.03, gloss: 1 }, m).ball(S, [0.44, 0.16, -0.66], [0.28, 0.05, 0.2], RUST, {}, m);
  box(b, S, [-0.86, -0.05, 0.9], [0.16, 0.14, 0.2], DARK, { r: 0.04 }, m); box(b, S, [-1.02, -0.08, 0.92], [0.24, 0.18, 0.3], TAXI, { r: 0.08 }, m); box(b, S, [-1.02, -0.18, 0.92], [0.18, 0.02, 0.22], GLASS, { r: 0.02, gloss: 1 }, m);
}

/** A torn sheet for the cloth to swing: front teal, back darker, a ragged hem. */
function cape(b: Bricks): void {
  const cols = 18, rows = 26, tall = 3.5;
  const hem = (u: number) => tall - 0.42 * Math.abs(Math.sin(u * 23.7 + 1.3)) * (0.4 + 0.6 * Math.abs(Math.sin(u * 7.1))) - (Math.abs(u - 0.32) < 0.05 ? 0.5 : 0) - (Math.abs(u - 0.78) < 0.04 ? 0.35 : 0);
  const sheet = (out: number, flip: boolean) => {
    const pos: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= cols; k++) {
      const u = k / cols, v = r / rows, w = 1.5 + 0.9 * v, x = (u - 0.5) * w;
      const y = -v * hem(u), z = 0.34 * (1 - v) ** 2 * (2 * u - 1) ** 2 - 0.06 * Math.sin(u * 9) * v + out;
      pos.push(x, y, z);
      if (r < rows && k < cols) {
        const a = r * (cols + 1) + k, c = a + cols + 1;
        if (flip) idx.push(a, a + 1, c, a + 1, c + 1, c);
        else idx.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  b.at("cape").add(sheet(-0.03, false), { color: TEAL });
  b.at("cape").add(sheet(0.0, true), { color: DEEP });
}

/** Sir Rustalot: a scrapped taxi that somebody rebuilt as a knight. */
export function boss(): Body {
  const b = new Bricks();
  head(b);
  torso(b);
  hips(b);
  arms(b);
  legs(b);
  sword(b);
  shield(b);
  cape(b);
  const skin = matter();
  return { clay: b.clay(JOINTS), stiff: true, skin: [skin], paint: () => skin };
}
