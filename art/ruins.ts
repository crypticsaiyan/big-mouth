import { blend, Model } from "./kit/model.ts";
import { around, both, bowl, box, chew, cut, dent, fbm, grow, half, join, limb, melt, mirror, noise, push, put, ring, rod, rope, spin, type Solid, type V3 } from "./kit/sdf.ts";

/** Loose stone and iron for the arena. Each joint is one object, placed by the game. */
const stone = (light = "#8d877c", dark = "#4d4a45") => ({
  color: (p: V3) => blend(dark, light, 0.25 + fbm(p[0] * 0.5, p[1] * 0.35, p[2] * 0.5) * 1.1),
});
const iron = { color: "#4a4642", metal: 1, gloss: 0.3, wear: 0.4 };

/** Fluted shaft from the ground to `h`, broken along a slanted jagged line. */
const shaft = (h: number, r: number): Solid => {
  const body = push(rod(r, h / 2 + 1, 0.05), (x, _y, z) => -0.055 * Math.pow(Math.abs(Math.cos(Math.atan2(x, z) * 10)), 0.6));
  return put(body, [0, h / 2, 0]);
};
const snapped = (s: Solid, at: number, tilt: number, seed: number): Solid => both(s, push(half([tilt, 1, tilt * 0.6], at), (x, y, z) => (fbm(x * 1.6 + seed, y * 1.6, z * 1.6) - 0.45) * 1.5));
const foot: Solid = join(put(box(1.25, 0.28, 1.25, 0.06), [0, 0.28, 0]), put(rod(1.12, 0.14, 0.12), [0, 0.68, 0]), put(rod(0.98, 0.1, 0.08), [0, 0.9, 0]));
const head: Solid = join(spin([[0, 8.0], [0.86, 8.0], [0.9, 8.15], [0.86, 8.25], [1.2, 8.75], [0, 8.75]], 0.03), put(box(1.35, 0.22, 1.35, 0.05), [0, 8.95, 0]));
const old = (s: Solid, seed: number, bite = 0.1): Solid => dent(chew(s, 0.9, bite, seed), 0.03, 1.6, seed);

const brazier = (): Solid => join(
  bowl([[0.02, 1.45], [0.4, 1.5], [0.72, 1.78], [0.8, 2.05]], 0.06),
  put(ring(0.82, 0.05), [0, 2.08, 0]),
  around(limb([0, 2.05, 0.82], [0, 2.4, 0.92], 0.045, 0.02), 8),
  put(ring(0.5, 0.04), [0, 1.0, 0]),
  around(rope([[0, 1.5, 0.45], [0, 1.0, 0.5], [0, 0.4, 0.62], [0, 0.03, 0.9]], 0.055, 8), 3, 20),
);

/** The way in: a tall arch between buttresses, with a grim lintel. */
const gate = (): Solid => {
  const arch = (w: number, spring: number): Solid => (x, y) => (y < spring ? Math.abs(x) - w : Math.hypot(x, y - spring) - w);
  const wall = put(box(7.2, 6.4, 1.1, 0.08), [0, 6.4, 0]);
  const joints = push(wall, (x, y) => {
    const row = Math.floor(y / 0.95), a = Math.abs(((y / 0.95) % 1) - 0.5) * 2, b = Math.abs((((x / 1.9 + (row % 2) * 0.5) % 1) + 1) % 1 - 0.5) * 2;
    return -0.05 * Math.max(0, Math.max(a, b * 1.0) - 0.93) * 14;
  });
  const voussoirs: Solid = (x, y, z) => {
    const r = Math.hypot(x, y - 6.0), a = Math.atan2(x, y - 6.0);
    const d = Math.max(Math.abs(r - 3.95) - 0.5, Math.abs(z - 0.75) - 0.6, y < 6 ? Math.abs(Math.abs(x) - 3.95) - 0.5 : -9);
    return d + 0.05 * Math.max(0, Math.abs((((a * 5.2) % 1) + 1) % 1 - 0.5) * 2 - 0.9) * 10;
  };
  const sides = mirror(join(put(box(1.15, 7.2, 1.7, 0.08), [6.6, 7.2, 0.3]), put(box(1.45, 0.35, 2.0, 0.08), [6.6, 14.4, 0.3]), put(box(1.4, 0.5, 1.95, 0.08), [6.6, 0.5, 0.3]), put(box(1.35, 0.2, 1.9, 0.06), [6.6, 9.6, 0.3])));
  const crown = join(put(box(5.6, 0.3, 1.6, 0.06), [0, 12.0, 0.3]), put(box(5.4, 0.9, 1.2, 0.08), [0, 13.0, 0.1]));
  const body = cut(join(joints, voussoirs, crown, sides), arch(3.45, 6.0));
  const ragged = both(body, push(half([0.12, 1, 0], 13.7), (x, y, z) => (fbm(x * 0.55 + 4, y * 0.5, z * 0.5) - 0.42) * 6));
  return dent(chew(ragged, 1.4, 0.12, 3), 0.05, 0.8, 2);
};
const grille = (): Solid => {
  const bars = (x: number) => x - Math.round(x / 0.72) * 0.72;
  return (x, y, z) => {
    const v = Math.max(Math.hypot(bars(x), z) - 0.075, Math.abs(x) - 3.5), h = Math.max(Math.hypot(bars(y), z + 0.08) - 0.06, Math.abs(x) - 3.5);
    return Math.max(Math.min(v, h), y - 9.6, -y + 0.1);
  };
};
const block = (a: number, b: number, c: number, seed: number): Solid => dent(chew(box(a, b, c, 0.08), 0.8, 0.22, seed), 0.06, 1.1, seed);
const boulder = (r: number, seed: number): Solid => push(grow(box(r * 0.6, r * 0.42, r * 0.55, 0.1), r * 0.12), (x, y, z) => (fbm(x * 1.3 + seed, y * 1.3, z * 1.3) - 0.45) * r * 0.7 + (noise(x * 4, y * 4, z * 4 + seed) - 0.5) * 0.05);

export function sculpt(): Model {
  const m = new Model("ruins");
  const o = { cell: 0.06, reach: 9, error: 0.02 };
  // Far apart, so nothing shades its neighbor when the soft shadows are baked.
  let row = 0;
  const add = (name: string, s: Solid, paint = stone() as Parameters<Model["add"]>[2], opt = o) => m.joint(name, null, [18 * row++, 0, 0]).add(name, s, paint, opt);
  add("column", old(melt(0.08, foot, both(shaft(8.2, 0.82), half([0, 1, 0], 8.1)), head), 1));
  add("broken", old(join(foot, snapped(shaft(6, 0.82), 4.6, 0.35, 2)), 5));
  add("stump", old(join(foot, snapped(shaft(3, 0.82), 1.9, -0.3, 7)), 9));
  add("drum", old(put(snapped(put(shaft(4.6, 0.82), [0, -2.3, 0]), 1.7, 0.4, 4), [0, 0.8, 0], [0, 0, 90]), 12));
  add("block", block(0.9, 0.55, 0.7, 3));
  add("slab", block(1.4, 0.3, 0.9, 8));
  add("boulder", boulder(1, 5));
  add("gate", gate(), stone("#857f74", "#45423e"), { cell: 0.09, reach: 17, error: 0.035 });
  add("grille", grille(), iron, { cell: 0.035, reach: 11, error: 0.012 });
  add("brazier", brazier(), iron, { cell: 0.025, reach: 4, error: 0.008 });
  return m;
}
