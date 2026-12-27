/** The Champion: a lion with a big mane, a big grin and an open jacket. Drawn as a doll of two meters; the boss is three times that. */
import { ball, box, egg, limb, mirror, put, rope, type Solid, type V3 } from "../kit/sdf.ts";
import { clamp, comb, cord, facing, flat, hard, lerp, lock, loft, loop, melt4, type P2, patch, plus, ramp, rounded, soft, type Strand, touch, unit } from "./form.ts";
import { blend, hex, Made, type Rgb } from "./made.ts";

const { abs, atan2, cos, floor, hypot, max, min, PI, sin } = Math;
const third = (v: V3): V3 => [v[0] / 3, v[1] / 3, v[2] / 3];

const C = {
  fur: hex("#ffb23e"), skin: hex("#fbb37a"), cream: hex("#fff0d6"), mane: hex("#ea2a5a"), root: hex("#9c1448"), flame: hex("#ff981c"),
  coat: hex("#7c3cec"), flap: hex("#5a26c0"), gold: hex("#ffbd24"), ink: hex("#2a1030"), nose: hex("#6b2430"), throat: hex("#5e0d28"), tongue: hex("#ff6079"),
  tooth: hex("#fffaf0"), feather: hex("#fbf6ff"), lilac: hex("#b9a4ec"), wrap: hex("#f6ead8"), shorts: hex("#e02750"), white: hex("#ffffff"),
};
const metal = { metal: 1, gloss: 0.7 };

const sym = (pts: P2[]): P2[] => [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y] as P2)];
const at = (pts: P2[], [x, y]: P2, k: number): P2[] => pts.map(([a, b]) => [x + a * k, y + b * k]);
/** Pulls a point onto a surface and lifts it off again. */
const onto = (s: Solid, p: V3, lift: number): V3 => {
  const e = 0.002;
  let q = p;
  for (let i = 0; i < 6; i++) {
    const n = unit([s(q[0] + e, q[1], q[2]) - s(q[0] - e, q[1], q[2]), s(q[0], q[1] + e, q[2]) - s(q[0], q[1] - e, q[2]), s(q[0], q[1], q[2] + e) - s(q[0], q[1], q[2] - e)]);
    q = plus(q, n, (lift - s(...q)) * 0.8);
  }
  return q;
};
/** Which way a surface looks near a point. */
const way = (s: Solid, [x, y, z]: V3): V3 => unit([s(x + 0.01, y, z) - s(x - 0.01, y, z), s(x, y + 0.01, z) - s(x, y - 0.01, z), s(x, y, z + 0.01) - s(x, y, z - 0.01)]);
const grown = (s: Solid, by: number): Solid => (x, y, z) => s(x, y, z) - by;
/** Between two heights, with soft edges. */
const slice = (s: Solid, lo: number, hi: number, r = 0.008): Solid => (x, y, z) => rounded(s(x, y, z), max(lo - y, y - hi), r);
const tongue = (belly: number, tip = 0.9) => (t: number) => (t < belly ? lerp(0.72, 1, ramp(0, belly, t)) : max(0, 1 - ((t - belly) / (1 - belly)) ** 1.7) ** tip);
const BOLT: P2[] = [[0.3, 1], [-0.62, -0.12], [-0.1, -0.12], [-0.34, -1], [0.62, 0.16], [0.08, 0.16], [0.52, 1]];
/** The grin of the show, one unit from corner to middle. */
const LIPS = loop(sym([[0, 0.33], [0.2, 0.385], [0.52, 0.36], [0.86, 0.37], [1, 0.33], [0.86, 0.02], [0.52, -0.33], [0, -0.47]]), 5);
const GAPE = loop(sym([[0, 0.215], [0.3, 0.235], [0.62, 0.225], [0.835, 0.235], [0.76, 0.04], [0.45, -0.215], [0, -0.32]]), 5);

function badge(m: Made, joint: string, on: Solid, [ax, ay]: P2, size: number, side: 1 | -1, cube: [V3, number], cell: number, tris: number): void {
  const lips = flat(at(LIPS, [ax, ay], size)), gape = flat(at(GAPE, [ax, ay], size));
  m.add(joint, "grin lips", patch(on, facing((x, y) => max(lips(x, y), -gape(x, y) - size * 0.02), side), size * 0.1, size * 0.07), ...cube, { color: hex("#f0283c"), gloss: 0.7, cell, tris });
  m.add(joint, "grin gap", patch(on, facing(gape, side), size * 0.02, 0.001), ...cube, { color: C.ink, cell: cell * 1.5, tris: 160 });
  const tooth = (x: number, y: number) => {
    const u = (x - ax) / size, v = (y - ay) / size, w = 0.3, k = Math.round(u / w), split = 0.055 * u * u - 0.055;
    return max(gape(x, y) + size * 0.02, (0.022 - (w / 2 - abs(u - k * w))) * size, (0.02 - abs(v - split)) * size);
  };
  m.add(joint, "grin teeth", patch(on, facing(tooth, side), size * 0.08, size * 0.045), ...cube, { color: C.tooth, gloss: 0.8, cell, tris });
}

/* ---------- head ---------- */

const HEAD: [V3, number] = [[0, 2.15, 0.08], 0.36];
const skull = loft([[1.885, 0.13, 0.1, 2.2, 0, 0], [1.93, 0.175, 0.14, 2.3, 0, 0.02], [2.0, 0.213, 0.178, 2.4, 0, 0.035], [2.08, 0.232, 0.195, 2.5, 0, 0.04], [2.17, 0.232, 0.197, 2.5, 0, 0.04], [2.26, 0.212, 0.186, 2.4, 0, 0.035], [2.34, 0.168, 0.155, 2.3, 0, 0.025], [2.41, 0.08, 0.08, 2.2, 0, 0.01]], 0.03);
/** What the mouth takes out of the front of the head. */
const HOLE = flat(loop(sym([[0, 2.035], [0.09, 2.04], [0.15, 2.02], [0.158, 1.96], [0.15, 1.86], [0, 1.82]]), 5));
/** The whole mouth is drawn level and then bent into a grin. */
const smile = (s: Solid): Solid => (x, y, z) => s(x, y - 1.75 * min(x * x, 0.03), z);
const hole = smile((x, y, z) => rounded(HOLE(x, y), -0.03 - z, 0.03));
/** Where the teeth stand: an arch seen from above. */
const arch = (deg: number, k: number, y: number): [V3, number] => {
  const a = (deg * PI) / 180, w = 0.135 * k, l = 0.2 * k;
  return [[w * sin(a), y, 0.065 + l * cos(a)], (atan2(sin(a) / w, cos(a) / l) * 180) / PI];
};
const row = (y: number, k: number, up: 1 | -1, tall: number): Solid => {
  const list = [[9.5, 0.0215, 1], [27.5, 0.0195, 0.92], [43, 0.024, 1.5], [59, 0.0215, 0.9], [73, 0.021, 0.8]].flatMap(([deg, w, h]) => [1, -1].map((s) => {
    const [p, yaw] = arch(deg! * s, k, y + up * tall * h!), fang = deg === 43, half = tall * h!;
    return fang
      ? put((x, q, z) => (hypot(x / 0.0255, z / 0.018) - (1 - 0.86 * ramp(-half * 0.6, half * 1.25, q * up))) * 0.0155 + max(0, abs(q) - half), p, [0, yaw, 0])
      : put(box(w!, half, 0.013, 0.0095), p, [0, yaw, 0]);
  }));
  return (x, y_, z) => {
    let d = 1;
    for (const s of list) d = min(d, s(x, y_, z));
    return d;
  };
};

function head(m: Made): void {
  const j = "head";
  const bridge = limb([0, 2.29, 0.19], [0, 2.14, 0.278], 0.032, 0.036), cheek = mirror(put(egg(0.07, 0.055, 0.05), [0.15, 2.075, 0.155], [0, 35, 0])), brow = mirror(put(egg(0.082, 0.026, 0.04), [0.1, 2.275, 0.185], [0, 20, 20]));
  const tuft = (a: V3, b: V3, c: V3, w: number) => lock({ pts: [a, b, c], wide: (t) => w * (1 - t) ** 0.75 + 0.006, thick: (t) => 0.03 * (1 - t) ** 0.75 + 0.007, up: [0.5, 0.2, 1], grooves: 0, deep: 0 }).solid;
  const tufts = mirror(melt4(0.012, tuft([0.18, 2.1, 0.1], [0.245, 2.06, 0.1], [0.305, 2.05, 0.07], 0.05), tuft([0.17, 2.03, 0.1], [0.235, 1.985, 0.1], [0.285, 1.955, 0.08], 0.05), tuft([0.155, 1.97, 0.09], [0.2, 1.92, 0.1], [0.225, 1.875, 0.09], 0.042)));
  const solid = melt4(0.03, skull, bridge, cheek, brow, tufts), face: Solid = (x, y, z) => max(solid(x, y, z), -hole(x, y, z));
  m.add(j, "face", face, ...HEAD, { color: C.fur, glow: 0.07, gloss: 0.3, cell: 0.0065, tris: 2780 });
  m.add(j, "throat", (x, y, z) => max(abs(hole(x, y, z) + 0.004) - 0.005, skull(x, y, z) + 0.006, 1.93 - y), ...HEAD, { color: C.throat, gloss: 0.2, cell: 0.007, tris: 460 });

  // Cream muzzle: two puffs and a lip that runs around the upper half of the mouth.
  const puff = mirror(put(egg(0.088, 0.047, 0.07), [0.068, 2.082, 0.235], [0, 18, -8])), rim: V3[] = [-1, 1].flatMap((s) => (s < 0 ? [90, 74, 55, 36, 16] : [16, 36, 55, 74, 90]).map((d) => {
    const [p] = arch(d * s, 1.1, 0), y = lerp(2.048, 1.985, ramp(30, 95, d));
    return [p[0], y, p[2] + 0.002] as V3;
  }));
  const lip = smile(rope(rim, (t) => lerp(0.017, 0.029, 1 - abs(t * 2 - 1)), 26));
  m.add(j, "muzzle", (x, y, z) => soft(puff(x, y, z), lip(x, y, z), 0.03), [0, 2.05, 0.18], 0.2, { color: C.cream, gloss: 0.35, cell: 0.005, tris: 1120 });
  for (const [x, y] of [[0.075, 2.097], [0.105, 2.08], [0.075, 2.067]] as P2[]) {
    const p = touch(puff, [x, y, 0.5], [0, 0, -1]);
    m.add(j, "whisker dots", mirror(put(ball(0.0062), p)), [0, 2.08, 0.25], 0.15, { color: hex("#c98a5a"), cell: 0.003, tris: 90 });
  }
  const snout = put((x, y, z) => egg(0.062 * lerp(0.6, 1.12, ramp(-0.04, 0.03, y)), 0.036, 0.034)(x, y, z), [0, 2.138, 0.306], [-12, 0, 0]);
  m.add(j, "nose", snout, [0, 2.138, 0.3], 0.09, { color: C.nose, gloss: 0.95, cell: 0.004, tris: 320 });
  m.add(j, "upper teeth", smile(row(2.042, 1, -1, 0.0335)), [0, 2.02, 0.15], 0.17, { color: C.tooth, gloss: 0.85, glow: 0.22, cell: 0.0042, tris: 1000 });

  // Eyes: clear layers of paint, each a little higher than the one before.
  const on = grown(melt4(0.03, skull, brow), 0.004), E: P2 = [0.096, 2.2];
  const white = flat(loop(at([[-0.053, -0.004], [-0.044, 0.018], [0.004, 0.047], [0.056, 0.064], [0.073, 0.03], [0.056, -0.028], [0.008, -0.05], [-0.035, -0.036]], E, 1), 6));
  const disc = (x0: number, y0: number, a: number, b = a) => (x: number, y: number) => (hypot((x - E[0] - x0) / a, (y - E[1] - y0) / b) - 1) * min(a, b);
  const eye = (name: string, f: (x: number, y: number) => number, lift: number, color: Rgb | ((p: V3) => Rgb), tris: number, more = {}) => m.add(j, name, mirror(patch(on, facing(f, 1), lift, 0.003)), [0, 2.2, 0.2], 0.2, { color, gloss: 0.9, cell: 0.0034, tris, ...more });
  eye("eye rim", (x, y) => white(x, y) - 0.0095, 0.004, C.ink, 700);
  eye("eye white", white, 0.0085, C.white, 600);
  eye("iris", (x, y) => max(disc(-0.008, 0.002, 0.036, 0.04)(x, y), white(x, y) + 0.001), 0.0115, ([, y]) => blend(hex("#ffc21f"), hex("#d65a08"), ramp(2.185, 2.225, y)), 420);
  eye("pupil", (x, y) => max(disc(-0.008, 0.004, 0.0205, 0.026)(x, y), white(x, y) + 0.001), 0.0145, C.ink, 260);
  m.add(j, "eye light", (x, y, z) => patch(on, facing((u, v) => min(hypot(u - 0.097, v - 2.217) - 0.0095, hypot(u - 0.079, v - 2.19) - 0.0045), 1), 0.0175, 0.003)(abs(x), y, z), [0, 2.2, 0.2], 0.16, { color: C.white, glow: 0.6, cell: 0.003, tris: 220 });
  const arc: V3[] = ([[0.022, 2.224], [0.06, 2.252], [0.115, 2.284], [0.176, 2.297]] as P2[]).map(([x, y]) => onto(melt4(0.03, skull, bridge, brow), [x, y, 0.26 - x * 0.35], 0.008));
  m.add(j, "brows", mirror(rope(arc, (t) => lerp(0.013, 0.0195, ramp(0, 0.4, t)) * (1 - 0.75 * ramp(0.6, 1, t)), 16)), [0, 2.26, 0.2], 0.2, { color: C.root, gloss: 0.4, cell: 0.004, tris: 400 });

  const ear = mirror(put(egg(0.072, 0.076, 0.036), [0.246, 2.315, 0.098], [0, 18, -28])), scoop = mirror(put(egg(0.05, 0.056, 0.032), [0.247, 2.306, 0.134], [0, 18, -28]));
  m.add(j, "ears", (x, y, z) => hard(ear(x, y, z), -scoop(x, y, z), 0.02), [0, 2.31, 0.05], 0.34, { color: C.fur, glow: 0.07, gloss: 0.3, cell: 0.006, tris: 520 });
  m.add(j, "inner ears", mirror(put(egg(0.054, 0.06, 0.02), [0.244, 2.305, 0.104], [0, 18, -28])), [0, 2.31, 0.05], 0.34, { color: hex("#e2701e"), gloss: 0.2, cell: 0.006, tris: 200 });

  shades(m);
  mane(m);
}

/** Sunglasses pushed up into the hair. */
function shades(m: Made): void {
  const place = (s: Solid) => put(s, [0, 2.4, 0.175], [-30, 0, 0]), curveBack = (s: Solid): Solid => (x, y, z) => s(x, y, z + x * x * 1.3);
  const shape = flat(loop([[0.02, 0.028], [0.1, 0.05], [0.198, 0.052], [0.192, -0.012], [0.15, -0.05], [0.07, -0.052], [0.026, -0.022]], 5)), cube: [V3, number] = [[0, 2.4, 0.12], 0.26];
  const frame: Solid = (x, y, z) => rounded(abs(shape(abs(x), y)) - 0.012, abs(z) - 0.015, 0.007), nose = limb([-0.03, 0.02, 0.004], [0.03, 0.02, 0.004], 0.011);
  const arm = mirror(limb([0.196, 0.03, -0.004], [0.262, -0.055, -0.13], 0.0105, 0.009));
  m.add("head", "shades frame", (x, y, z) => min(place(curveBack((a, b, c) => soft(frame(a, b, c), nose(a, b, c), 0.01)))(x, y, z), place((a, b, c) => arm(a, b, c + 0.05))(x, y, z)), ...cube, { color: C.gold, ...metal, cell: 0.0045, tris: 1120 });
  m.add("head", "shades glass", place(curveBack((x, y, z) => rounded(shape(abs(x), y) + 0.004, abs(z) - 0.007, 0.004))), ...cube, { color: ([, y]) => blend(hex("#a04cff"), hex("#3a128e"), ramp(2.35, 2.43, y)), gloss: 1, cell: 0.005, tris: 320 });
  const glint = flat([[0.1, 0.034], [0.128, 0.036], [0.09, -0.034], [0.066, -0.03]]), thin = flat([[0.142, 0.036], [0.152, 0.036], [0.114, -0.034], [0.104, -0.034]]);
  m.add("head", "shades glint", place(curveBack((x, y, z) => rounded(min(glint(abs(x), y), thin(abs(x), y)), abs(z - 0.009) - 0.0025, 0.001))), ...cube, { color: hex("#d9b4ff"), glow: 0.35, cell: 0.003, tris: 140 });
}

const HEART: V3 = [0, 2.17, 0];
interface Curl { a: number; from: number; to: number; z: [number, number]; w: number; turn: number; hue: "mane" | "flame"; thick?: number }
/** One big carved tongue of mane, growing outward around the face. 0 degrees is up, the right side is positive. */
const curl = ({ a, from, to, z, w, turn, thick = 0.045 }: Curl): Strand => {
  const p = (k: number, r: number, zz: number): V3 => {
    const q = ((a + turn * k) * PI) / 180;
    return [HEART[0] + sin(q) * r, HEART[1] + cos(q) * r * 0.9, zz];
  };
  const pts = [p(0, from, z[0]), p(0.06, lerp(from, to, 0.38), z[0] + 0.03), p(0.38, lerp(from, to, 0.74), lerp(z[0], z[1], 0.6) + 0.015), p(1, to, z[1])], q = ((a + turn * 0.3) * PI) / 180;
  const full = tongue(0.42);
  return lock({ pts, wide: (t) => w * full(t) + 0.003, thick: (t) => thick * full(t) ** 0.8 + 0.003, up: [sin(q) * 0.45, cos(q) * 0.45, 1], grooves: 1, deep: 0.3 });
};

function mane(m: Made): void {
  const j = "head", groups: Record<"mane" | "flame" | "deep", Strand[]> = { mane: [], flame: [], deep: [] };
  // Around the face.
  for (const [a, to, w, turn, hue] of [
    [4, 0.35, 0.062, -34, "flame"], [-24, 0.33, 0.06, -30, "mane"], [31, 0.33, 0.06, 30, "mane"], [58, 0.345, 0.058, 30, "mane"], [-52, 0.345, 0.058, -32, "flame"],
    [84, 0.36, 0.058, 26, "flame"], [-80, 0.36, 0.058, -26, "mane"], [110, 0.35, 0.056, 24, "mane"], [-107, 0.35, 0.056, -24, "mane"], [135, 0.33, 0.052, 20, "mane"], [-133, 0.34, 0.052, -20, "flame"],
  ] as [number, number, number, number, "mane" | "flame"][]) groups[hue].push(curl({ a, from: 0.17, to, z: [0.01, abs(abs(a) - 62) < 25 ? -0.01 : 0.04], w, turn, hue, thick: 0.05 }));
  // The big outer ones.
  for (const [a, to, w, turn, hue] of [
    [-14, 0.44, 0.078, -30, "mane"], [18, 0.45, 0.074, 24, "mane"], [46, 0.46, 0.074, 30, "flame"], [-44, 0.46, 0.076, -30, "mane"], [72, 0.47, 0.07, 26, "mane"], [-70, 0.47, 0.07, -28, "mane"],
    [98, 0.45, 0.068, 26, "mane"], [-96, 0.46, 0.068, -26, "flame"], [124, 0.42, 0.064, 22, "flame"], [-122, 0.42, 0.064, -22, "mane"], [150, 0.38, 0.06, 16, "mane"], [-149, 0.38, 0.06, -16, "mane"],
  ] as [number, number, number, number, "mane" | "flame"][]) groups[hue].push(curl({ a, from: 0.2, to, z: [-0.075, -0.06], w, turn, hue, thick: 0.055 }));
  // Down the back, in three rows.
  for (const [row, y, z, out, drop, n] of [[0, 2.42, -0.1, 0.13, 0.22, 4], [1, 2.27, -0.175, 0.1, 0.24, 5], [2, 2.1, -0.19, 0.07, 0.3, 4]] as const) for (let i = 0; i < n; i++) {
    const s = i - (n - 1) / 2, x = s * (row === 1 ? 0.125 : 0.13), side = s * 0.045, lift = -0.02 * (i % 2);
    const pts: V3[] = [[x * 0.8, y, z + abs(x) * 0.25], [x, y - drop * 0.3, z - out * 0.8 + abs(x) * 0.3], [x + side * 0.7, y - drop * 0.72, z - out + abs(x) * 0.35 + lift], [x + side * 1.6 + 0.02, y - drop * 1.12, z - out - 0.035 + abs(x) * 0.4]];
    const full = tongue(0.45);
    groups[(i + row) % 3 === 1 ? "flame" : row === 1 ? "deep" : "mane"].push(lock({ pts, wide: (t) => 0.085 * full(t) + 0.003, thick: (t) => 0.048 * full(t) ** 0.8 + 0.003, up: [s * 0.25, 0.2, -1], grooves: 1, deep: 0.3 }));
  }
  const tint = (list: Strand[], root: Rgb, body: Rgb, tip: Rgb) => (p: V3): Rgb => {
    let d = Infinity, t = 0;
    for (const s of list) {
      const e = s.solid(...p);
      if (e < d) [d, t] = [e, s.at(...p).t];
    }
    return blend(blend(root, body, ramp(0.05, 0.45, t)), tip, ramp(0.55, 1, t));
  };
  const cube: [V3, number] = [[0, 2.15, -0.06], 0.56];
  m.add(j, "mane", comb(groups.mane, 0.008), ...cube, { color: tint(groups.mane, C.root, C.mane, hex("#ff3f63")), gloss: 0.35, glow: 0.05, cell: 0.009, tris: 3440 });
  m.add(j, "mane deep", comb(groups.deep, 0.008), ...cube, { color: tint(groups.deep, C.root, hex("#b8154a"), C.mane), gloss: 0.35, glow: 0.05, cell: 0.009, tris: 600 });
  m.add(j, "mane flame", comb(groups.flame, 0.008), ...cube, { color: tint(groups.flame, hex("#e0560c"), C.flame, hex("#ffc53a")), gloss: 0.35, glow: 0.05, cell: 0.009, tris: 2120 });
  m.add(j, "mane heart", put(egg(0.27, 0.27, 0.15), [0, 2.17, -0.085]), ...cube, { color: C.root, gloss: 0.2, cell: 0.012, tris: 320 });
}

function jaw(m: Made): void {
  const j = "jaw", cube: [V3, number] = [[0, 1.93, 0.13], 0.21];
  const bowl = loft([[1.872, 0.062, 0.075, 2.3, 0, 0.165], [1.89, 0.098, 0.118, 2.4, 0, 0.15], [1.92, 0.132, 0.158, 2.4, 0, 0.127], [1.955, 0.146, 0.176, 2.4, 0, 0.115], [1.978, 0.148, 0.18, 2.4, 0, 0.112]], 0.014);
  const hollow = loft([[1.925, 0.085, 0.11, 2.3, 0, 0.11], [1.96, 0.112, 0.142, 2.3, 0, 0.11], [2.02, 0.12, 0.15, 2.3, 0, 0.11]], 0.02);
  m.add(j, "chin", smile((x, y, z) => hard(bowl(x, y, z), -hollow(x, y, z), 0.01)), ...cube, { color: C.cream, gloss: 0.35, cell: 0.005, tris: 1000 });
  m.add(j, "mouth floor", (x, y, z) => max(hollow(x, y, z) - 0.004, y - 1.945), ...cube, { color: C.throat, cell: 0.007, tris: 200 });
  m.add(j, "lower teeth", smile(row(1.95, 0.9, 1, 0.0205)), ...cube, { color: C.tooth, gloss: 0.85, glow: 0.22, cell: 0.0042, tris: 860 });
  const lick = put(egg(0.078, 0.026, 0.105), [0, 1.955, 0.125], [-6, 0, 0]);
  m.add(j, "tongue", (x, y, z) => lick(x, y, z) + 0.008 * Math.exp(-((x / 0.012) ** 2)), ...cube, { color: C.tongue, gloss: 0.8, cell: 0.006, tris: 260 });
  // A golden goatee in three points.
  const beard = [[0, 0.105, 0.046, 0], [0.036, 0.08, 0.034, 0.018], [-0.036, 0.08, 0.034, -0.018]].map(([x, long, w, out]) => {
    const full = tongue(0.3);
    return lock({ pts: [[x!, 1.918, 0.272 - abs(x!) * 0.5], [x! + out! * 0.4, 1.918 - long! * 0.45, 0.292 - abs(x!) * 0.5], [x! + out!, 1.918 - long!, 0.272]], wide: (t) => w! * full(t) + 0.002, thick: (t) => 0.027 * full(t) + 0.002, up: [0, 0.2, 1], grooves: 0, deep: 0 });
  });
  m.add(j, "goatee", comb(beard, 0.006), [0, 1.87, 0.27], 0.13, { color: blend(C.fur, C.flame, 0.35), gloss: 0.4, cell: 0.0045, tris: 460 });
}

/* ---------- body ---------- */

const trunk = loft([[1.12, 0.21, 0.138, 2.5, 0, 0], [1.2, 0.212, 0.141, 2.5, 0, 0], [1.3, 0.219, 0.144, 2.5, 0, 0], [1.42, 0.255, 0.156, 2.5, 0, 0], [1.54, 0.302, 0.17, 2.5, 0, 0], [1.64, 0.322, 0.174, 2.5, 0, 0], [1.72, 0.3, 0.16, 2.4, 0, 0], [1.785, 0.215, 0.135, 2.3, 0, 0], [1.84, 0.13, 0.112, 2.1, 0, 0.005], [1.93, 0.112, 0.105, 2, 0, 0.012]], 0.02);
const chest = melt4(0.026, trunk, mirror(put(egg(0.125, 0.082, 0.07), [0.104, 1.6, 0.135], [0, 14, -8])));
const sixpack: Solid = (() => {
  const rows = [[1.455, 0.047, 0.036], [1.375, 0.045, 0.036], [1.3, 0.042, 0.033]].map(([y, w, h]) => mirror(put(egg(w!, h!, 0.03), [0.05, y!, 0.137], [0, 6, 0])));
  return (x, y, z) => {
    let d = chest(x, y, z);
    if (abs(d) > 0.08) return d;
    for (const r of rows) d = soft(d, r(x, y, z), 0.014);
    return d;
  };
})();
const OPEN = flat(loop(sym([[0, 1.95], [0.12, 1.95], [0.142, 1.78], [0.118, 1.62], [0.108, 1.47], [0.13, 1.34], [0.165, 1.2], [0, 1.15]]), 4));
/** Tucked under the belt. */
const HEM = 1.15, coatEdge: Solid = (x, y, z) => (z > 0 ? -OPEN(x, y) : -0.2);
const coat = grown(chest, 0.022);

function torso(m: Made): void {
  const j = "torso", cube: [V3, number] = [[0, 1.52, 0], 0.42];
  m.add(j, "skin", sixpack, ...cube, { color: C.skin, gloss: 0.3, cell: 0.008, tris: 1460 });
  m.add(j, "coat", patch(chest, (x, y, z) => max(coatEdge(x, y, z), HEM - y, y - 1.83), 0.022, 0.01, 0.012), ...cube, { color: C.coat, gloss: 0.35, cell: 0.0075, tris: 1720 });
  const keep: Solid = (_x, y, z) => max(HEM - 0.004 - y, y - 1.83, -z * 0.5);
  const edge = cord(coat, coatEdge, 0.0135), hem = cord(coat, (_, y) => y - HEM, 0.0135);
  m.add(j, "piping", (x, y, z) => min(max(edge(x, y, z), keep(x, y, z)), max(hem(x, y, z), z > 0 ? -OPEN(x, y) - 0.012 : -1)), ...cube, { color: C.gold, ...metal, cell: 0.0055, tris: 1580 });

  // Folded lapels with bolts.
  const LAP = flat(loop([[0.128, 1.8], [0.2, 1.785], [0.262, 1.69], [0.232, 1.6], [0.168, 1.535], [0.115, 1.5], [0.112, 1.6], [0.135, 1.72]], 3)), on = mirror(patch(chest, facing((x, y) => max(LAP(x, y), -OPEN(x, y) - 0.004), 1), 0.04, 0.012));
  m.add(j, "lapels", on, ...cube, { color: C.flap, gloss: 0.4, cell: 0.006, tris: 660 });
  m.add(j, "lapel piping", mirror((x, y, z) => max(cord(grown(chest, 0.036), facing((a, b) => max(LAP(a, b), -OPEN(a, b) - 0.004), 1), 0.0095)(x, y, z), 0.02 - z)), ...cube, { color: C.gold, ...metal, cell: 0.005, tris: 1000 });
  const stud = (list: P2[], r: number, s: Solid): Solid => {
    const balls = list.map(([x, y]) => put(egg(r, r, r * 0.8), touch(s, [x, y, 0.6], [0, 0, -1])));
    return mirror((x, y, z) => balls.reduce((d, f) => min(d, f(x, y, z)), 1));
  };
  m.add(j, "bolts", stud([[0.188, 1.705], [0.176, 1.635], [0.152, 1.565]], 0.0165, grown(chest, 0.038)), ...cube, { color: C.gold, ...metal, cell: 0.0045, tris: 600 });
  const flash = flat(at(BOLT, [0.193, 1.385], 0.088));
  m.add(j, "flash", mirror(patch(chest, facing(flash, 1), 0.031, 0.006)), ...cube, { color: hex("#ffd02e"), gloss: 0.6, cell: 0.005, tris: 460 });
  badge(m, j, coat, [0, 1.48], 0.19, -1, [[0, 1.5, -0.17], 0.2], 0.005, 640);

  // Feathers around the neck.
  const list = (row: 0 | 1) => (row ? [78, 112, 146, 180] : [44, 72, 100, 130, 162]).flatMap((deg) => (deg === 180 ? [1] : [1, -1]).map((s) => {
    const a = (deg * PI) / 180, X = sin(a) * s, Z = cos(a), wide = abs(X), long = lerp(0.15, 0.22, wide) * (row ? 0.82 : 1), y0 = row ? 1.85 : 1.82;
    const pts = [0, 0.35, 0.7, 1].map((t) => onto(grown(trunk, 0.024), [X * (0.115 + long * t), y0 - t * lerp(0.13, 0.055, wide) * (row ? 0.75 : 1), Z * (0.1 + long * t * 0.45)], (row ? 0.046 : 0.02) + 0.045 * t * t)), full = tongue(0.42, 0.95);
    return lock({ pts, wide: (t) => (row ? 0.05 : 0.054) * full(t) + 0.003, thick: (t) => 0.02 * full(t) + 0.004, up: way(trunk, pts[2]!), grooves: 0, deep: 0 });
  }));
  plume(m, j, "collar", list(0), list(1), [[0, 1.76, 0], 0.38], 1100);
}

/** Two rows of feathers: lilac below, white above. */
function plume(m: Made, joint: string, name: string, low: Strand[], high: Strand[], cube: [V3, number], tris: number): void {
  const paint = (list: Strand[], root: Rgb, tip: Rgb) => (p: V3): Rgb => {
    let d = Infinity, t = 0;
    for (const s of list) {
      const e = s.solid(...p);
      if (e < d) [d, t] = [e, s.at(...p).t];
    }
    return blend(root, tip, ramp(0.1, 0.75, t));
  };
  m.add(joint, `${name} low`, comb(low, 0.003), ...cube, { color: paint(low, C.lilac, hex("#efe6ff")), glow: 0.06, gloss: 0.25, cell: 0.0055, tris });
  m.add(joint, `${name} high`, comb(high, 0.003), ...cube, { color: paint(high, hex("#dccffa"), C.feather), glow: 0.08, gloss: 0.25, cell: 0.0055, tris });
}

/* ---------- belt and trunks ---------- */

const seat = loft([[0.93, 0.12, 0.09, 2.3, 0, 0], [0.98, 0.2, 0.138, 2.5, 0, 0], [1.05, 0.24, 0.158, 2.6, 0, 0], [1.11, 0.234, 0.156, 2.6, 0, 0], [1.165, 0.22, 0.15, 2.5, 0, 0]], 0.02);
/** Everything here stays below 1.17: from there up the game bends the waist, and a wrung belt looks broken. */
function hips(m: Made): void {
  const j = "hips", cube: [V3, number] = [[0, 1.12, 0], 0.32], front: [V3, number] = [[0, 1.115, 0.16], 0.18];
  m.add(j, "trunks", seat, ...cube, { color: C.shorts, gloss: 0.6, cell: 0.009, tris: 460 });
  const waist = loft([[1.0, 0.232, 0.155, 2.6, 0, 0], [1.2, 0.224, 0.152, 2.6, 0, 0]], 0.02);
  const strap = slice(grown(waist, 0.022), 1.065, 1.168, 0.01);
  m.add(j, "belt", strap, ...cube, { color: C.ink, gloss: 0.6, cell: 0.007, tris: 460 });
  m.add(j, "belt edge", (x, y, z) => min(cord(grown(waist, 0.022), (_, v) => v - 1.162, 0.009)(x, y, z), cord(grown(waist, 0.022), (_, v) => v - 1.071, 0.009)(x, y, z)), ...cube, { color: C.gold, ...metal, cell: 0.005, tris: 720 });
  // The plate is flatter than the belly, or it would look like a barrel.
  const dish: Solid = (x, _y, z) => z - 0.172 + x * x * 0.9;
  const PLATE = flat(loop(sym([[0, 0.112], [0.06, 0.092], [0.13, 0.082], [0.158, 0], [0.13, -0.082], [0.06, -0.1], [0, -0.122]]), 5)), plate = (k: number): ((x: number, y: number) => number) => (x, y) => PLATE(x, y - 1.115) + k;
  m.add(j, "plate", (x, y, z) => patch(dish, facing(plate(0), 1), 0.024, 0.012, 0.05)(x, y, z), ...front, { color: C.gold, ...metal, cell: 0.005, tris: 460 });
  m.add(j, "plate rim", cord(grown(dish, 0.024), facing(plate(0.013), 1), 0.01), ...front, { color: hex("#ffdf6b"), ...metal, cell: 0.0045, tris: 600 });
  m.add(j, "plate field", patch(grown(dish, 0.024), facing(plate(0.024), 1), 0.003, 0.002), ...front, { color: C.flap, gloss: 0.7, cell: 0.005, tris: 300 });
  badge(m, j, grown(dish, 0.027), [0, 1.122], 0.112, 1, front, 0.0036, 640);
  const side = (r: number, by: number): Solid => mirror((x, y, z) => {
    const a = atan2(x, z) - 1.02, R = hypot(x, z);
    return rounded(hypot(a * R, y - 1.116) - r, abs(waist(x, y, z) - 0.02) - by, 0.006);
  });
  m.add(j, "side plates", side(0.052, 0.018), ...cube, { color: C.gold, ...metal, cell: 0.006, tris: 400 });
  m.add(j, "side stones", side(0.03, 0.026), ...cube, { color: C.mane, gloss: 1, cell: 0.005, tris: 240 });
}

/* ---------- right arm ---------- */

const ARM = 0.4067, limbOf = loft([[1.03, 0.07, 0.078, 2.1, ARM, 0], [1.1, 0.08, 0.088, 2.1, ARM, 0], [1.2, 0.121, 0.128, 2.2, ARM, 0], [1.28, 0.126, 0.132, 2.2, ARM, 0], [1.373, 0.092, 0.098, 2.1, ARM, 0], [1.45, 0.116, 0.126, 2.1, ARM, 0.004], [1.54, 0.134, 0.146, 2.2, ARM, 0.006], [1.65, 0.134, 0.148, 2.2, ARM, 0], [1.75, 0.112, 0.128, 2.2, ARM - 0.006, 0], [1.83, 0.06, 0.07, 2.1, ARM - 0.02, 0]], 0.03);
/** Turns of a bandage: each one lies over the end of the one before. */
const bandage = (s: Solid, pitch: number, lean: number, cx: number, cz: number, deep = 0.006): Solid => (x, y, z) => {
  const d = s(x, y, z);
  if (abs(d) > 0.05) return d;
  const v = (y + lean * sin(atan2(x - cx, z - cz) + 0.6)) / pitch, k = v - floor(v);
  return d - deep * (k < 0.86 ? 0.35 + 0.65 * (k / 0.86) : ramp(1, 0.86, k));
};

const WRIST: V3 = [ARM, 1.075, 0], BIG = 1.95, TILT = (8 * PI) / 180;
const inHand = (s: Solid): Solid => (x, y, z) => {
  const px = (x - WRIST[0]) / BIG, py = (y - WRIST[1]) / BIG, pz = (z - WRIST[2]) / BIG;
  return s(px, py * cos(TILT) + pz * sin(TILT), -py * sin(TILT) + pz * cos(TILT)) * BIG;
};
/** Back of the hand at +x, thumb at +z. */
const FINGERS = [0.0525, 0.0175, -0.0175, -0.0505].map((z, i) => ({ z, r: [0.0225, 0.0238, 0.0228, 0.02][i]!, low: [0, -0.004, -0.001, 0.006][i]! }));
const finger = (i: number): Solid => {
  const { z, r, low } = FINGERS[i]!, [a, b, c, d] = [[0.024, -0.094 + low * 0.4, z], [-0.016, -0.132 + low, z * 0.99], [-0.064, -0.108 + low, z * 0.95], [-0.052, -0.066 + low, z * 0.92]] as [V3, V3, V3, V3];
  return melt4(0.008, limb(a, b, r * 1.08, r * 1.02), limb(b, c, r * 1.02, r * 0.98), limb(c, d, r * 0.98, r * 0.88));
};
const palm: Solid = melt4(0.022, put(box(0.0375, 0.058, 0.0685, 0.032), [0.004, -0.05, -0.001]), limb([-0.004, 0.06, -0.01], [0, -0.02, -0.004], 0.044, 0.05), limb([-0.012, -0.02, 0.042], [-0.03, -0.055, 0.066], 0.032, 0.027));
const thumb = melt4(0.008, limb([-0.022, -0.046, 0.07], [-0.052, -0.082, 0.089], 0.0265, 0.0245), limb([-0.052, -0.082, 0.089], [-0.0835, -0.1, 0.05], 0.0245, 0.0205));

function arm(m: Made): void {
  const j = "armR", cube: [V3, number] = [[ARM, 1.35, 0], 0.5], hand: [V3, number] = [[ARM - 0.02, 0.92, 0.02], 0.27];
  m.add(j, "arm", slice(limbOf, 1.24, 1.9), ...cube, { color: C.skin, gloss: 0.3, cell: 0.008, tris: 660 });
  m.add(j, "sleeve", slice(grown(limbOf, 0.022), 1.612, 1.9, 0.01), ...cube, { color: C.coat, gloss: 0.35, cell: 0.008, tris: 520 });
  m.add(j, "sleeve piping", cord(grown(limbOf, 0.02), (_x, y) => y - 1.612, 0.0165), ...cube, { color: C.gold, ...metal, cell: 0.006, tris: 400 });
  m.add(j, "wraps", slice(bandage(grown(limbOf, 0.006), 0.046, 0.014, ARM, 0), 1.03, 1.315), ...cube, { color: C.wrap, gloss: 0.2, cell: 0.006, tris: 1120 });
  const band = slice(grown(limbOf, 0.026), 1.105, 1.185, 0.01), rim = grown(limbOf, 0.026);
  m.add(j, "wristband", band, ...cube, { color: C.coat, gloss: 0.45, cell: 0.006, tris: 400 });
  m.add(j, "studs", (x, y, z) => {
    const a = atan2(x - ARM, z), step = (2 * PI) / 8, k = Math.round(a / step) * step, r = hypot(x - ARM, z);
    return hypot(r * sin(a - k), y - 1.146, rim(x, y, z) * 1.15) - 0.0195;
  }, ...cube, { color: C.gold, ...metal, cell: 0.005, tris: 660 });
  const all = FINGERS.map((_, i) => finger(i));
  m.add(j, "fingers", inHand((x, y, z) => {
    let d = thumb(x, y, z);
    for (const f of all) d = soft(d, f(x, y, z), 0.0035);
    return d;
  }), ...hand, { color: C.skin, gloss: 0.3, cell: 0.0075, tris: 1120 });
  const wrapped = melt4(0.012, palm, ...FINGERS.map((f) => limb([0.026, -0.09 + f.low * 0.4, f.z], [0.02, -0.06, f.z * 0.92], f.r * 1.2, 0.014)));
  m.add(j, "hand wraps", inHand(bandage(grown(wrapped, 0.001), 0.026, 0.012, 0, 0, 0.0035)), ...hand, { color: C.wrap, gloss: 0.2, cell: 0.0065, tris: 1180 });
}

function pad(m: Made): void {
  const dome = put(egg(0.158, 0.13, 0.17), [0.4, 1.735, 0]), cube: [V3, number] = [[0.46, 1.74, 0], 0.32];
  const list = (row: 0 | 1) => (row ? [14, 52, 90, 128, 166] : [-4, 32, 70, 110, 148, 184]).map((deg) => {
    const a = (deg * PI) / 180, X = sin(a), Z = cos(a), long = (row ? 0.19 : 0.25) + 0.045 * X;
    const pts = [0, 0.35, 0.7, 1].map((t) => {
      const r = 0.05 + long * t, q = onto(dome, [0.385 + X * r, 1.88 - (row ? 0.42 : 0.62) * r * r * 6, Z * r * 1.02], (row ? 0.044 : 0.016));
      return plus(q, [X * 0.075, row ? 0.045 : 0.025, Z * 0.04], t ** 2.4);
    }), full = tongue(0.42, 0.95);
    return lock({ pts, wide: (t) => (row ? 0.066 : 0.07) * full(t) + 0.003, thick: (t) => 0.022 * full(t) + 0.004, up: way(dome, pts[2]!), grooves: 0.5, deep: 0.4 });
  });
  plume(m, "padR", "pad", list(0), list(1), cube, 760);
}

/* ---------- right leg ---------- */

const LEG = 0.143;
function leg(m: Made): void {
  const j = "legR", cube: [V3, number] = [[LEG, 0.55, 0.03], 0.6], low: [V3, number] = [[LEG, 0.25, 0.05], 0.28];
  const bare = melt4(0.02, loft([[0.38, 0.09, 0.096, 2.1, LEG, 0], [0.5, 0.1, 0.108, 2.1, LEG, -0.006], [0.6, 0.092, 0.1, 2.1, LEG, 0], [0.683, 0.088, 0.096, 2.1, LEG, 0.008], [0.78, 0.106, 0.116, 2.2, LEG, 0.002], [0.9, 0.11, 0.12, 2.2, LEG, 0]], 0.02), put(egg(0.05, 0.05, 0.03), [LEG, 0.69, 0.092]));
  m.add(j, "knee", bare, ...cube, { color: C.skin, gloss: 0.3, cell: 0.008, tris: 460 });
  const satin = loft([[0.73, 0.139, 0.146, 2.3, LEG + 0.006, 0.016], [0.8, 0.134, 0.142, 2.3, LEG + 0.004, 0.012], [0.92, 0.131, 0.144, 2.4, LEG + 0.004, 0.006], [1.02, 0.122, 0.146, 2.4, LEG, 0.002], [1.1, 0.09, 0.12, 2.3, LEG - 0.01, 0]], 0.012);
  const pleats: Solid = (x, y, z) => satin(x, y, z) - 0.006 * cos(atan2(x - LEG, z) * 9) * ramp(1.0, 0.76, y);
  m.add(j, "shorts", slice(pleats, 0.755, 1.1), ...cube, { color: C.shorts, gloss: 0.6, cell: 0.008, tris: 860 });
  m.add(j, "shorts hem", slice(grown(pleats, 0.009), 0.738, 0.785, 0.007), ...cube, { color: C.gold, gloss: 0.6, cell: 0.006, tris: 520 });
  m.add(j, "shorts stripe", patch(pleats, (x, y, z) => max(abs(z) - 0.036, 0.77 - y, y - 1.05, LEG - x), 0.007, 0.004), ...cube, { color: C.gold, gloss: 0.6, cell: 0.006, tris: 260 });

  const shaft = loft([[0.06, 0.09, 0.11, 2.2, LEG, 0], [0.14, 0.092, 0.108, 2.2, LEG, 0], [0.24, 0.094, 0.104, 2.1, LEG, 0], [0.36, 0.1, 0.106, 2.1, LEG, 0], [0.47, 0.106, 0.11, 2.1, LEG, 0.004]], 0.014);
  const toe = put(egg(0.112, 0.085, 0.135), [LEG + 0.004, 0.075, 0.125]), heel = put(egg(0.1, 0.09, 0.1), [LEG, 0.075, -0.02]);
  const boot: Solid = (x, y, z) => hard(soft(soft(shaft(x, y, z), toe(x, y, z), 0.07), heel(x, y, z), 0.05), 0.03 - y, 0.01);
  m.add(j, "boot", boot, ...low, { color: C.coat, gloss: 0.6, cell: 0.007, tris: 720 });
  m.add(j, "boot cuff", slice(grown(shaft, 0.009), 0.43, 0.488, 0.012), ...low, { color: C.wrap, gloss: 0.3, cell: 0.006, tris: 260 });
  m.add(j, "boot trim", (x, y, z) => min(cord(grown(shaft, 0.004), (_, v) => v - 0.43, 0.011)(x, y, z), max(cord(boot, (_, v, w) => (w - 0.152) * 0.92 - (v - 0.1) * 0.35, 0.0105)(x, y, z), 0.05 - y)), ...low, { color: C.gold, ...metal, cell: 0.005, tris: 460 });
  const SOLE = flat(loop([[0, -0.13], [0.075, -0.115], [0.106, -0.03], [0.104, 0.07], [0.122, 0.16], [0.09, 0.255], [0, 0.285], [-0.09, 0.255], [-0.118, 0.16], [-0.1, 0.07], [-0.104, -0.03], [-0.075, -0.115]], 4));
  m.add(j, "sole", (x, y, z) => rounded(SOLE(x - LEG, z), abs(y - 0.03) - 0.024, 0.01), ...low, { color: C.white, gloss: 0.4, cell: 0.007, tris: 320 });
  const laces: Solid = (x, y, z) => {
    const k = clamp(Math.round((y - 0.19) / 0.052), 0, 4);
    return max(cord(boot, (_, v) => v - 0.19 - k * 0.052, 0.0105, 0.002)(x, y, z), hypot(max(0, abs(x - LEG) - 0.048), max(0, -z)) - 0.004);
  };
  m.add(j, "laces", laces, ...low, { color: C.white, gloss: 0.3, cell: 0.0045, tris: 600 });
  const zap = flat(at(BOLT, [0.01, 0.285], 0.07));
  m.add(j, "boot flash", patch(boot, (x, y, z) => max(zap(z, y), LEG - x), 0.009, 0.005), ...low, { color: hex("#ffd02e"), gloss: 0.6, cell: 0.005, tris: 200 });
}

/** The tails of the coat. The game hangs a net of points into them. */
function tails(m: Made): void {
  const top = 1.16, end = 0.515, cube: [V3, number] = [[0, 0.86, -0.2], 0.46];
  const t = (y: number) => clamp((top - y) / (top - end)), half = (y: number) => lerp(0.232, 0.33, t(y) ** 0.8), slit = (y: number) => 0.075 * max(0, (t(y) - 0.42) / 0.58) ** 1.3 - 0.012;
  const sheet: Solid = (x, y, z) => (z + 0.19 + 0.05 * t(y) - 0.9 * x * x * (1 - 0.5 * t(y)) - 0.014 * t(y) * cos(x * 38)) * 0.86;
  const rim = (x: number, y: number) => max(abs(x) - half(y), slit(y) - abs(x), y - top, end + 0.05 * ramp(0.1, 0.33, abs(x)) - y);
  m.add("cloth", "tails", (x, y, z) => rounded(abs(sheet(x, y, z)) - 0.0095, rim(x, y), 0.006), ...cube, { color: (_, n) => (n[2] > 0 ? C.mane : C.coat), gloss: 0.35, cell: 0.008, tris: 1120, bend: 0.4 });
  m.add("cloth", "tails piping", (x, y, z) => max(hypot(sheet(x, y, z), rim(x, y) + 0.004) - 0.0155, y - top + 0.004), ...cube, { color: C.gold, gloss: 0.6, cell: 0.0065, tris: 1000 });
}

export function champion(): Made {
  const m = new Made(3, ([
    ["hips", null, [0, 3.6, 0]], ["torso", "hips", [0, 0.2, 0]], ["head", "torso", [0, 1.8, 0.1]], ["jaw", "head", [0, 0.36, 0]], ["cloth", "hips", [0, 0.2, -0.6]], ["armR", "torso", [1.2, 1.3, 0]], ["padR", "armR", [0.04, 0.14, 0]], ["legR", null, [0.42, 3.12, 0]],
  ] as [string, string | null, V3][]).map(([n, p, v]) => [n, p, third(v)]));
  for (const part of [head, jaw, torso, hips, arm, pad, leg, tails]) part(m);
  return m;
}
