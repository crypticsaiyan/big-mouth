import type { Matrix4 } from "three";
import { G, lathe, noodle, poly, type V3 } from "../gfx/sculpt";
import { blade, block, grow, post, side, toward, wraps, type Kit, type Pen } from "./armory-kit";

/**
 * Things to swing, in meters, the hand at the origin. The blade points along +Y with its edge to +Z, the flat faces look
 * along X. Everything is about one and a half times real, and fatter than real, so it reads from five meters.
 */
export type Make = (s: Pen, k: Kit) => void;

const RED = { color: "#d8322a", gloss: 0.7 }, CREAM = { color: "#f3ead8", gloss: 0.4 };

/** Grip, guard and pommel of a knightly sword. `long` is the grip, `wide` the guard. */
function hilt(s: Pen, k: Kit, long: number, wide: number, at = 0.16): void {
  post(s, k.grip, [0, at - 0.03 - long / 2, 0], 0.08, long, 14);
  wraps(s, k.gold, 0, 0, at - 0.03 - long, at - 0.03, 0.088, Math.round(long / 0.07));
  block(s, k.gold, [0, at, 0], [0.1, 0.075, wide], 0.3);
  for (const z of [-1, 1]) s.add(G.ball(14), { ...k.gold, at: [0, at + 0.02, z * (wide / 2 + 0.02)], scale: [0.1, 0.11, 0.1] });
  block(s, k.gold, [0, at + 0.01, 0], [0.12, 0.13, 0.15], 0.3);
  for (const x of [-1, 1]) s.add(G.gem(1), { ...k.trim, at: [x * 0.06, at + 0.01, 0], scale: [0.03, 0.08, 0.08] });
  s.add(G.ball(16), { ...k.gold, at: [0, at - long - 0.07, 0], scale: [0.13, 0.12, 0.13] });
  s.add(G.gem(1), { ...k.trim, at: [0, at - long - 0.07, 0], scale: [0.14, 0.06, 0.06] });
}

export const BLADES: Record<string, Make> = {
  sword(s, k) {
    blade(s, k, [[-0.09, 0.2], [0.09, 0.2], [0.08, 1.02], [0, 1.22], [-0.08, 1.02]], 0.055, [[-0.022, 0.26], [0.022, 0.26], [0.018, 0.86], [0, 0.92], [-0.018, 0.86]]);
    hilt(s, k, 0.26, 0.48);
  },
  greatsword(s, k) {
    blade(s, k, [[-0.14, 0.26], [0.14, 0.26], [0.13, 1.5], [0, 1.78], [-0.13, 1.5]], 0.07, [[-0.035, 0.42], [0.035, 0.42], [0.03, 1.28], [0, 1.36], [-0.03, 1.28]]);
    // A leather-wrapped ricasso, so the second hand has somewhere to go.
    block(s, k.grip, [0, 0.33, 0], [0.085, 0.1, 0.3], 0.2);
    side(s, [[-0.36, 0.12], [-0.08, 0.17], [0.08, 0.17], [0.36, 0.12], [0.4, 0.27], [0.08, 0.25], [-0.08, 0.25], [-0.4, 0.27]], 0.11, k.gold);
    s.add(G.gem(1), { ...k.trim, at: [0, 0.21, 0], scale: [0.15, 0.13, 0.13] });
    post(s, k.grip, [0, -0.12, 0], 0.09, 0.5, 14);
    wraps(s, k.dark, 0, 0, -0.37, 0.13, 0.098, 7);
    s.add(G.gem(0), { ...k.gold, at: [0, -0.45, 0], scale: [0.16, 0.18, 0.16] });
  },
  katana(s, k) {
    const bend = (y: number) => -0.13 * ((y - 0.2) / 1.05) ** 2;
    const edge: [number, number][] = [], back: [number, number][] = [], hamon: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const y = 0.2 + (i / 8) * 0.98;
      edge.push([0.06 + bend(y), y]);
      back.unshift([-0.05 + bend(y), y]);
      hamon.push([0.035 + bend(y) - Math.sin(i * 2.1) * 0.009, y]);
    }
    const tip: [number, number] = [-0.04 + bend(1.32), 1.32];
    side(s, [...edge, tip, ...back], 0.045, k.steel);
    // The temper line: a bright wavy band along the cutting side.
    side(s, [...edge.map(([z, y]): [number, number] => [z + 0.012, y]), [tip[0] + 0.01, tip[1] + 0.01], ...hamon.slice().reverse()], 0.05, k.edge, [0, 0, 0], 0.005);
    block(s, k.gold, [0, 0.2, 0.005], [0.06, 0.06, 0.13], 0.2);
    post(s, k.black, [0, 0.155, 0], 0.24, 0.03, 8);
    s.add(G.ring(0.18), { ...k.gold, at: [0, 0.155, 0], rot: [90, 0, 0], scale: [0.25, 0.25, 0.12] });
    post(s, k.trim.glow ? k.trim : CREAM, [0, -0.04, 0], 0.075, 0.36, 12);
    for (let y = -0.19; y < 0.12; y += 0.065) for (const x of [-1, 1]) block(s, k.black, [x * 0.032, y, 0], [0.02, 0.034, 0.08], 0.3, [45, 0, 0]);
    post(s, k.gold, [0, -0.235, 0], 0.085, 0.04, 12);
  },
  saber(s, k) {
    post(s, { color: "#c8d0dc", metal: 1, gloss: 1 }, [0, -0.02, 0], 0.09, 0.38, 18);
    for (let i = 0; i < 6; i++) post(s, k.black, [0, -0.15 + i * 0.04, 0], 0.1, 0.022, 18);
    post(s, k.dark, [0, 0.21, 0], 0.115, 0.09, 18, 0.5, 0.42);
    block(s, RED, [0, 0.08, 0.05], [0.03, 0.05, 0.03], 0.4);
    post(s, k.dark, [0, -0.23, 0], 0.08, 0.05, 18, 0.5, 0.35);
    // The beam: a white-hot core that glows in its color.
    s.add(G.capsule(0.5, 9), { color: k.tint, glow: 1, gloss: 1, at: [0, 0.86, 0], scale: [0.1, 0.12, 0.1] });
    s.add(G.capsule(0.5, 9), { color: "#ffffff", glow: 1, gloss: 1, at: [0, 0.86, 0], scale: [0.055, 0.124, 0.055] });
  },
  dagger(s, k) {
    blade(s, k, [[-0.055, 0.13], [0.06, 0.13], [0.055, 0.42], [0.0, 0.56], [-0.05, 0.42]], 0.045, [[-0.013, 0.17], [0.013, 0.17], [0.01, 0.4], [0, 0.44], [-0.01, 0.4]]);
    block(s, k.gold, [0, 0.11, 0], [0.08, 0.05, 0.26], 0.35);
    post(s, k.grip, [0, -0.0, 0], 0.07, 0.18, 12);
    wraps(s, k.black, 0, 0, -0.08, 0.08, 0.076, 3);
    s.add(G.ball(12), { ...k.gold, at: [0, -0.11, 0], scale: 0.09 });
  },
  machete(s, k) {
    const outline: [number, number][] = [[-0.06, 0.13], [0.07, 0.13], [0.1, 0.5], [0.13, 0.84], [0.1, 1.0], [-0.06, 0.94]];
    side(s, grow(outline, 0.032), 0.02, k.edge, [0, 0, 0], 0.006);
    side(s, outline, 0.04, { color: "#3d434d", metal: 1, gloss: 0.7 });
    side(s, [[-0.06, 0.13], [-0.03, 0.13], [-0.03, 0.9], [-0.06, 0.94]], 0.048, k.steel, [0, 0, 0], 0.004);
    side(s, [[-0.06, 0.14], [0.065, 0.14], [0.05, 0.0], [0.065, -0.12], [0.03, -0.2], [-0.06, -0.19]], 0.07, k.grip);
    for (const y of [0.06, -0.1]) s.add(G.rod(0.5, 0.5, 10), { ...k.gold, at: [0, y, 0.0], rot: [0, 0, 90], scale: [0.03, 0.08, 0.03] });
    s.add(G.ring(0.2), { ...k.trim, at: [0, -0.2, -0.04], rot: [0, 90, 0], scale: 0.07 });
  },
  axe(s, k) {
    post(s, k.wood, [0, 0.2, 0], 0.08, 1.12, 12);
    wraps(s, k.grip, 0, 0, -0.32, -0.02, 0.09, 4);
    const head: [number, number][] = [[0.04, 0.58], [0.18, 0.52], [0.32, 0.42], [0.4, 0.55], [0.42, 0.7], [0.39, 0.86], [0.31, 0.96], [0.18, 0.84], [0.04, 0.8]];
    side(s, grow(head.slice(2, 7).concat([[0.3, 0.7]]), 0.03), 0.03, k.edge, [0, 0, 0], 0.006);
    side(s, head, 0.085, k.steel);
    block(s, k.dark, [0, 0.69, -0.02], [0.12, 0.26, 0.16], 0.25);
    block(s, k.dark, [0, 0.69, -0.12], [0.1, 0.13, 0.1], 0.25);
    s.add(G.gem(1), { ...k.trim, at: [0, 0.69, 0.16], scale: [0.11, 0.07, 0.07] });
    s.add(G.ball(10), { ...k.dark, at: [0, -0.37, 0], scale: [0.1, 0.07, 0.1] });
  },
  battleaxe(s, k) {
    post(s, k.wood, [0, 0.12, 0], 0.085, 1.72, 12);
    wraps(s, k.grip, 0, 0, -0.18, 0.18, 0.095, 5);
    s.add(G.cone(10), { ...k.dark, at: [0, -0.8, 0], rot: [180, 0, 0], scale: [0.09, 0.16, 0.09] });
    for (const f of [1, -1]) {
      const head = ([[0.05, 0.66], [0.2, 0.58], [0.42, 0.42], [0.48, 0.72], [0.48, 1.02], [0.42, 1.24], [0.2, 1.06], [0.05, 0.98]] as [number, number][]).map(([z, y]): [number, number] => [z * f, y]);
      side(s, grow(head.slice(2, 6), 0.03), 0.03, k.edge, [0, 0, 0], 0.006);
      side(s, head, 0.075, k.steel);
    }
    block(s, k.gold, [0, 0.82, 0], [0.13, 0.4, 0.14], 0.25);
    s.add(G.gem(1), { ...k.trim, at: [0, 0.82, 0], scale: [0.16, 0.11, 0.11] });
    s.add(G.cone(10), { ...k.steel, at: [0, 1.16, 0], scale: [0.09, 0.26, 0.09] });
  },
  hammer(s, k) {
    post(s, k.wood, [0, 0.16, 0], 0.085, 0.98, 12);
    wraps(s, k.grip, 0, 0, -0.3, 0.0, 0.095, 4);
    block(s, k.steel, [0, 0.74, 0], [0.26, 0.27, 0.5], 0.2);
    for (const z of [-0.19, 0.19]) block(s, k.dark, [0, 0.74, z], [0.28, 0.29, 0.06], 0.2);
    block(s, k.gold, [0, 0.74, 0], [0.28, 0.12, 0.2], 0.2);
    for (const x of [-1, 1]) s.add(G.gem(1), { ...k.trim, at: [x * 0.14, 0.74, 0], scale: [0.05, 0.1, 0.1] });
    s.add(G.ball(10), { ...k.gold, at: [0, -0.35, 0], scale: [0.11, 0.08, 0.11] });
  },
  warhammer(s, k) {
    post(s, k.wood, [0, 0.2, 0], 0.08, 1.68, 12);
    wraps(s, k.grip, 0, 0, -0.42, -0.08, 0.09, 5);
    s.add(G.ball(10), { ...k.gold, at: [0, -0.66, 0], scale: [0.12, 0.1, 0.12] });
    block(s, k.steel, [0, 0.98, 0.2], [0.3, 0.32, 0.34], 0.18);
    block(s, k.dark, [0, 0.98, 0.38], [0.33, 0.35, 0.06], 0.25);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) s.add(G.cone(4), { ...k.steel, at: [x * 0.075, 0.98 + y * 0.08, 0.43], rot: [90, 45, 0], scale: [0.08, 0.08, 0.08] });
    s.add(G.cone(8), { ...k.steel, at: [0, 0.98, -0.26], rot: [-90, 0, 0], scale: [0.16, 0.44, 0.1] });
    block(s, k.gold, [0, 0.98, 0], [0.18, 0.4, 0.18], 0.25);
    s.add(G.gem(1), { ...k.trim, at: [0, 0.98, 0], scale: [0.21, 0.12, 0.12] });
    s.add(G.cone(8), { ...k.steel, at: [0, 1.3, 0], scale: [0.1, 0.26, 0.1] });
  },
  scythe(s, k) {
    s.add(noodle([[0, -0.7, 0], [0, 0, 0.03], [0, 0.7, -0.02], [0, 1.25, -0.08]], 0.042, 16, 10), { ...k.wood });
    wraps(s, k.grip, 0, 0, -0.15, 0.12, 0.095, 3);
    // The second handle halfway up, which makes the silhouette.
    s.add(G.rod(0.5, 0.5, 10), { ...k.wood, at: [0, 0.42, 0.08], rot: [90, 0, 0], scale: [0.05, 0.18, 0.05] });
    const outer: [number, number][] = [[-0.04, 1.32], [0.3, 1.36], [0.62, 1.3], [0.88, 1.14], [1.04, 0.92]], inner: [number, number][] = [[0.82, 1.04], [0.58, 1.14], [0.3, 1.17], [-0.04, 1.14]];
    side(s, grow([...inner.slice().reverse(), [1.04, 0.92]], 0.03).slice(0, 5), 0.024, k.edge, [0, 0, 0], 0.006);
    side(s, [...outer, ...inner], 0.045, { color: "#4a5263", metal: 1, gloss: 0.8 });
    block(s, k.dark, [0, 1.24, -0.06], [0.1, 0.18, 0.16], 0.25);
    s.add(G.gem(1), { ...k.trim, at: [0, 1.24, -0.06], scale: [0.12, 0.08, 0.08] });
    s.add(G.ball(10), { ...k.dark, at: [0, -0.74, 0], scale: [0.1, 0.08, 0.1] });
  },
  spear(s, k) {
    post(s, k.wood, [0, 0.2, 0], 0.075, 2.1, 12);
    wraps(s, k.grip, 0, 0, -0.16, 0.16, 0.085, 4);
    post(s, k.steel, [0, 1.3, 0], 0.09, 0.16, 12, 0.4, 0.5);
    for (const y of [1.17, 1.21]) post(s, RED, [0, y, 0], 0.11, 0.03, 12);
    if (k.lit) for (const y of [1.17, 1.21]) post(s, k.trim, [0, y, 0], 0.112, 0.012, 12);
    blade(s, k, [[0, 1.36], [0.16, 1.54], [0.13, 1.84], [0, 2.14], [-0.13, 1.84], [-0.16, 1.54]], 0.06, [[0, 1.42], [0.025, 1.56], [0.02, 1.86], [0, 1.95], [-0.02, 1.86], [-0.025, 1.56]]);
    s.add(G.cone(10), { ...k.dark, at: [0, -0.9, 0], rot: [180, 0, 0], scale: [0.085, 0.12, 0.085] });
  },
  trident(s, k) {
    const shaft = { color: "#2f8f8a", metal: 1, gloss: 0.9 };
    post(s, shaft, [0, 0.15, 0], 0.075, 2.0, 12);
    wraps(s, k.gold, 0, 0, -0.16, 0.16, 0.085, 4);
    side(s, [[-0.24, 1.22], [-0.2, 1.14], [0, 1.08], [0.2, 1.14], [0.24, 1.22], [0.2, 1.24], [0, 1.18], [-0.2, 1.24]], 0.07, k.gold);
    for (const z of [-0.22, 0, 0.22]) {
      const top = z ? 1.6 : 1.76;
      post(s, k.gold, [0, (1.2 + top) / 2, z], 0.05, top - 1.2, 10);
      blade(s, k, [[z - 0.055, top - 0.02], [z, top + 0.22], [z + 0.055, top - 0.02], [z + 0.02, top + 0.04], [z - 0.02, top + 0.04]], 0.04);
    }
    s.add(G.gem(1), { ...k.trim, at: [0, 1.15, 0], scale: [0.12, 0.12, 0.12] });
    s.add(G.cone(10), { ...k.gold, at: [0, -0.88, 0], rot: [180, 0, 0], scale: [0.085, 0.12, 0.085] });
  },
  mace(s, k) {
    post(s, k.dark, [0, 0.12, 0], 0.075, 0.78, 12);
    wraps(s, k.grip, 0, 0, -0.24, 0.08, 0.088, 4);
    post(s, k.gold, [0, 0.43, 0], 0.11, 0.06, 12);
    s.add(G.ball(18), { ...k.steel, at: [0, 0.62, 0], scale: 0.3 });
    const g = (1 + Math.sqrt(5)) / 2, dirs: V3[] = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) dirs.push([0, a, b * g], [a, b * g, 0], [b * g, 0, a]);
    for (const d of dirs) {
      const l = Math.hypot(...d), u: V3 = [d[0] / l, d[1] / l, d[2] / l];
      if (u[1] < -0.8) continue;
      s.add(G.cone(6), { ...k.edge, at: [u[0] * 0.17, 0.62 + u[1] * 0.17, u[2] * 0.17], rot: toward(u), scale: [0.08, 0.15, 0.08] });
    }
    s.add(G.ring(0.2), { ...k.trim, at: [0, 0.62, 0], rot: [90, 0, 0], scale: [0.31, 0.31, 0.2] });
    s.add(G.ball(10), { ...k.gold, at: [0, -0.3, 0], scale: [0.1, 0.08, 0.1] });
  },
  bat(s, k) {
    s.add(lathe([[0.06, -0.37], [0.062, -0.34], [0.034, -0.32], [0.034, 0.02], [0.042, 0.24], [0.06, 0.48], [0.072, 0.7], [0.074, 0.82], [0.062, 0.86], [0.001, 0.87]], 20, true), { color: "#d9a066", gloss: 0.6, at: [0, 0, 0], scale: [1.3, 1, 1.3] });
    post(s, k.black, [0, -0.15, 0], 0.096, 0.34, 14);
    for (let i = 0; i < 5; i++) post(s, { color: "#3a3d45", gloss: 0.4 }, [0, -0.3 + i * 0.075, 0], 0.1, 0.02, 14);
    s.add(G.ball(16), { ...k.trim, color: k.lit ? k.trim.color : "#d8322a", at: [0.078, 0.55, 0], scale: [0.03, 0.12, 0.08] });
  },
  chainsaw(s, k) {
    const body = { color: k.lit ? k.tint : "#ff7a12", gloss: 0.7 };
    // The hand is in the rear handle; the bar goes on along the arm.
    s.add(G.arc(0.16, Math.PI * 1.2), { ...k.black, at: [0, 0.04, -0.03], rot: [0, 90, -110], scale: [0.26, 0.26, 0.22] });
    block(s, body, [0, 0.28, 0.02], [0.2, 0.36, 0.26], 0.2);
    block(s, k.black, [0, 0.22, 0.02], [0.21, 0.12, 0.2], 0.2);
    for (let i = 0; i < 4; i++) block(s, k.dark, [0.11, 0.18 + i * 0.05, 0.02], [0.02, 0.025, 0.16], 0.4);
    s.add(noodle([[0, 0.12, 0.15], [0, 0.22, 0.24], [0, 0.4, 0.24], [0, 0.46, 0.14]], 0.022, 12, 8), { ...k.black });
    block(s, { color: "#d9dde3", gloss: 0.6 }, [-0.105, 0.3, 0.02], [0.02, 0.12, 0.16], 0.3);
    block(s, k.gold, [0, 0.34, -0.12], [0.12, 0.12, 0.05], 0.3);
    block(s, k.black, [0, 0.47, 0.13], [0.16, 0.04, 0.08], 0.3);
    const bar: [number, number][] = [[-0.065, 0.44], [0.065, 0.44], [0.06, 1.08], [0.03, 1.14], [-0.03, 1.14], [-0.06, 1.08]];
    side(s, grow(bar, 0.026), 0.03, { color: "#2a2d33", metal: 1, gloss: 0.6 }, [0, 0, 0], 0.006);
    side(s, bar, 0.036, k.steel);
    for (let y = 0.48; y < 1.1; y += 0.07) for (const z of [-1, 1]) s.add(G.cone(4), { ...k.edge, at: [0, y, z * 0.098], rot: [z * 90, 0, 0], scale: [0.03, 0.04, 0.04] });
    s.add(G.ball(10), { ...k.dark, at: [0, 1.1, 0], scale: [0.05, 0.05, 0.05] });
  },
  pan(s, k) {
    post(s, k.black, [0, 0.06, 0], 0.06, 0.42, 12);
    s.add(G.ring(0.25), { ...k.black, at: [0, -0.19, 0], rot: [0, 90, 0], scale: 0.09 });
    for (const y of [0.24, 0.28]) s.add(G.ball(8), { ...k.steel, at: [0, y, 0.04], scale: 0.03 });
    const iron = { color: "#2a2c31", metal: 0.4, gloss: 0.7 };
    // The face looks along +Z, so it is what hits.
    s.add(lathe([[0.001, -0.05], [0.24, -0.05], [0.28, -0.03], [0.3, 0.06], [0.28, 0.065], [0.001, 0.0]], 28), { ...iron, at: [0, 0.56, 0], rot: [-90, 0, 0] });
    s.add(G.ring(0.08), { ...iron, at: [0, 0.56, 0.065], scale: [0.6, 0.6, 0.5] });
    post(s, { color: "#5d636e", metal: 1, gloss: 0.5 }, [0, 0.56, 0.005], 0.5, 0.012, 28);
    s.add(G.rod(0.5, 0.5, 28), { color: "#5d636e", metal: 1, gloss: 0.5, at: [0, 0.56, 0.005], rot: [90, 0, 0], scale: [0.5, 0.012, 0.5] });
    if (k.lit) s.add(G.ring(0.06), { ...k.trim, at: [0, 0.56, 0.02], scale: [0.4, 0.4, 0.3] });
  },
  /** One throwing star, flat in the floor plane. */
  star(s, k) {
    const pts: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, r = i % 2 ? 0.075 : 0.25;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    s.add(poly(grow(pts, 0.032), 0.02, 0.006), { ...k.edge, rot: [90, 0, 0] });
    s.add(poly(pts, 0.045, 0.01), { color: "#3a414d", metal: 1, gloss: 0.8, rot: [90, 0, 0] });
    s.add(G.ring(0.3), { ...k.trim, rot: [90, 0, 0], scale: [0.12, 0.12, 0.16] });
  },
};

/** Draws into `s` as if everything were moved by `m` first. */
export const under = (s: Pen, m: Matrix4): Pen => ({ add: (g, o) => (s.add(g, o, m), s) as never });
