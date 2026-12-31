import { G, noodle, type Sculpt } from "../../gfx/sculpt";
import { strut } from "./heavy-kit";
import { block, mix, spike } from "./hunters-kit";

export type Dino = "rex" | "raptor" | "trike" | "zilla";
export interface Hide { kind: Dino; skin: string; belly: string; back: string; eye: string; scale: number }

/** Body, neck and tail of a beast on two legs, the hips at y 1.75, looking along +Z. Four legs for the one with horns. */
export function trunk(g: Sculpt, c: Hide): void {
  if (c.kind === "trike") {
    block(g, c.skin, [0, 1.45, -0.1], [1.7, 1.25, 2.6]);
    block(g, c.belly, [0, 1.0, 0], [1.4, 0.4, 2.2]);
    block(g, c.skin, [0, 1.35, -1.6], [0.9, 0.7, 0.9]);
    block(g, c.skin, [0, 1.2, -2.2], [0.5, 0.42, 0.8]);
    for (let i = 0; i < 5; i++) block(g, c.back, [0, 2.12, 0.8 - i * 0.45], [0.4, 0.16, 0.3]);
    return;
  }
  const zilla = c.kind === "zilla";
  block(g, c.skin, [0, 2.25, -0.15], [1.45, 1.4, 2.3], [-14, 0, 0]);
  block(g, c.belly, [0, 2.05, 0.35], [1.15, 1.1, 1.4], [-14, 0, 0]);
  block(g, c.skin, [0, 2.95, 0.95], [0.85, 1.0, 0.8], [-30, 0, 0]);
  for (const [i, z] of [-1.45, -2.35, -3.15].entries()) block(g, c.skin, [0, 2.0 - i * 0.35, z], [1.0 - i * 0.3, 0.85 - i * 0.22, 1.0], [12 + i * 6, 0, 0]);
  for (const f of [-1, 1]) {
    // The tiny arms are the joke.
    strut(g, c.skin, [f * 0.5, 2.35, 0.85], [f * 0.58, 2.08, 1.2], 0.1);
    strut(g, c.skin, [f * 0.58, 2.08, 1.2], [f * 0.55, 2.16, 1.42], 0.08);
    for (const x of [-0.05, 0.05]) spike(g, "#fffbe8", [f * 0.55 + x, 2.16, 1.42], [f * 0.55 + x, 2.08, 1.56], 0.035);
    block(g, c.skin, [f * 0.62, 1.95, -0.25], [0.55, 1.1, 1.2]);
  }
  for (let i = 0; i < (zilla ? 8 : 6); i++) {
    const z = 1.0 - i * 0.5, y = 3.05 - i * 0.2 - Math.max(0, i - 2) * 0.1;
    if (zilla) for (const x of [-0.18, 0, 0.18]) spike(g, c.back, [x, y, z], [x * 1.4, y + 0.55 - Math.abs(x), z - 0.15], 0.14, { glow: 0.85 });
    else block(g, c.back, [0, y + 0.06, z], [0.3, 0.16, 0.36], [-20, 0, 0]);
  }
}

/** Skull and upper teeth, the neck joint at the origin, the snout along +Z. */
export function skull(g: Sculpt, c: Hide): void {
  const gum = "#b32a3c", tooth = "#fffbe8";
  if (c.kind === "trike") {
    block(g, c.skin, [0, 0, 0.45], [0.9, 0.8, 1.1]);
    spike(g, "#f0dcb0", [0, -0.1, 1.0], [0, -0.3, 1.35], 0.2);
    spike(g, "#fff3d6", [0, 0.22, 0.9], [0, 0.7, 1.15], 0.12);
    for (const f of [-1, 1]) {
      spike(g, "#fff3d6", [f * 0.25, 0.35, 0.5], [f * 0.35, 0.75, 1.75], 0.13);
      g.add(G.ball(10), { color: "#fffdf4", gloss: 1, at: [f * 0.44, 0.15, 0.65], scale: 0.2 });
      g.add(G.ball(8), { color: "#130d16", at: [f * 0.5, 0.15, 0.7], scale: 0.1 });
    }
    g.add(G.rod(0.5, 0.5, 20), { color: c.back, at: [0, 0.45, -0.05], rot: [70, 0, 0], scale: [2.3, 0.14, 2.0] });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * Math.PI * 1.1;
      g.add(G.ball(8), { color: c.belly, at: [Math.sin(a) * 1.1, 0.45 + Math.cos(a) * 1.0, -0.4 + Math.cos(a) * 0.35], scale: 0.2 });
    }
    return;
  }
  block(g, c.skin, [0, 0.28, 0.55], [1.0, 0.78, 1.25]);
  block(g, c.skin, [0, 0.16, 1.32], [0.86, 0.52, 0.85]);
  block(g, gum, [0, -0.09, 0.95], [0.8, 0.12, 1.4]);
  for (const f of [-1, 1]) {
    g.add(G.ball(12), { color: "#fffdf4", gloss: 1, at: [f * 0.46, 0.46, 0.55], scale: [0.16, 0.3, 0.3] });
    g.add(G.ball(8), { color: c.eye, glow: 0.4, at: [f * 0.53, 0.46, 0.6], scale: [0.06, 0.16, 0.12] });
    block(g, mix(c.skin, "#000000", 0.35), [f * 0.38, 0.68, 0.6], [0.36, 0.12, 0.42], [0, 0, f * -18]);
    g.add(G.ball(8), { color: "#1a1218", at: [f * 0.17, 0.36, 1.74], scale: [0.1, 0.07, 0.1] });
    for (let i = 0; i < 6; i++) spike(g, tooth, [f * 0.36, -0.1, 0.55 + i * 0.22], [f * 0.35, -0.34 + (i % 2) * 0.08, 0.57 + i * 0.22], 0.06);
  }
  for (const x of [-0.2, 0, 0.2]) spike(g, tooth, [x, -0.1, 1.68], [x, -0.3, 1.7], 0.05);
  if (c.kind === "raptor") for (let i = 0; i < 4; i++) block(g, c.back, [0, 0.62 - i * 0.04, 0.2 + i * 0.3], [0.5, 0.1, 0.12]);
}
/** The lower jaw, its hinge at the origin. */
export function jaw(g: Sculpt, c: Hide): void {
  if (c.kind === "trike") return void spike(g, "#f0dcb0", [0, 0, 0.2], [0, -0.1, 0.55], 0.16);
  block(g, mix(c.belly, c.skin, 0.4), [0, -0.12, 0.72], [0.82, 0.24, 1.45]);
  block(g, "#e8616f", [0, 0.0, 0.62], [0.55, 0.06, 1.0]);
  for (const f of [-1, 1]) for (let i = 0; i < 5; i++) spike(g, "#fffbe8", [f * 0.32, 0, 0.42 + i * 0.24], [f * 0.31, 0.2, 0.44 + i * 0.24], 0.05);
}
/** A leg from the hip at the origin down to the sole at y -1.75. */
export function leg(g: Sculpt, c: Hide): void {
  block(g, c.skin, [0, -0.45, 0.05], [0.62, 1.05, 0.85]);
  block(g, c.skin, [0, -1.15, -0.12], [0.42, 0.85, 0.42], [-10, 0, 0]);
  block(g, mix(c.skin, "#000000", 0.15), [0, -1.63, 0.18], [0.62, 0.24, 0.9]);
  for (const x of [-0.2, 0, 0.2]) spike(g, "#fffbe8", [x, -1.63, 0.6], [x, -1.7, 0.82], 0.07);
  if (c.kind === "raptor") g.add(noodle([[0.25, -1.5, 0.3], [0.3, -1.25, 0.5], [0.3, -1.4, 0.75]], (t) => 0.07 * (1 - t) + 0.01, 8, 6), { color: "#fffbe8", gloss: 0.8 });
}
