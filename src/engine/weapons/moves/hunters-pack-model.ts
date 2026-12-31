import { G, noodle, type Sculpt } from "../../gfx/sculpt";
import { block, spike } from "./hunters-kit";

export type Breed = "wolf" | "dog" | "hyena" | "tiger" | "lion" | "panther" | "leopard";
export interface Coat { breed: Breed; fur: string; belly: string; dark: string; eye: string; cat: boolean }

/** A running animal about 1.6 meters long, looking along +Z, the mouth open at z 1.2, y 1. The legs come apart. */
export function beast(g: Sculpt, c: Coat): void {
  const { fur, belly, dark } = c, mane = c.breed === "lion";
  block(g, fur, [0, 0.82, -0.05], [0.56, 0.5, 1.2]);
  block(g, belly, [0, 0.62, 0], [0.44, 0.2, 1.0]);
  block(g, fur, [0, 0.9, 0.45], [0.62, 0.62, 0.52]);
  block(g, belly, [0, 0.8, 0.66], [0.4, 0.4, 0.16]);
  block(g, fur, [0, 1.12, 0.85], [0.5, 0.44, 0.5]);
  block(g, fur, [0, 1.06, c.cat ? 1.12 : 1.18], [0.32, 0.22, c.cat ? 0.28 : 0.42], [-8, 0, 0]);
  block(g, "#b32a3c", [0, 0.96, 1.05], [0.3, 0.06, 0.5]);
  block(g, belly, [0, 0.86, 1.08], [0.28, 0.12, 0.4], [24, 0, 0]);
  g.add(G.ball(8), { color: "#1a1218", gloss: 1, at: [0, 1.13, c.cat ? 1.27 : 1.39], scale: [0.14, 0.1, 0.1] });
  for (const f of [-1, 1]) {
    g.add(G.ball(10), { color: c.eye, glow: 0.6, gloss: 1, at: [f * 0.15, 1.24, 1.08], scale: [0.12, 0.1, 0.06] });
    block(g, dark, [f * 0.15, 1.33, 1.06], [0.18, 0.06, 0.08], [0, 0, f * -20]);
    spike(g, "#fffbe8", [f * 0.1, 0.99, 1.3], [f * 0.1, 0.88, 1.31], 0.035);
    spike(g, "#fffbe8", [f * 0.1, 0.9, 1.22], [f * 0.1, 0.99, 1.24], 0.03);
    if (c.breed === "dog") block(g, dark, [f * 0.28, 1.15, 0.78], [0.1, 0.36, 0.22], [0, 0, f * 12]);
    else if (c.cat) g.add(G.ball(10), { color: fur, at: [f * 0.19, 1.36, 0.78], scale: [0.16, 0.16, 0.08] });
    else spike(g, fur, [f * 0.15, 1.3, 0.8], [f * 0.2, 1.58, 0.76], 0.09);
  }
  if (mane) for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    block(g, dark, [Math.sin(a) * 0.36, 1.1 + Math.cos(a) * 0.34, 0.72], [0.28, 0.28, 0.3], [0, 0, (a * 180) / Math.PI]);
  }
  if (c.breed === "dog") block(g, "#e8342c", [0, 1.0, 0.66], [0.56, 0.1, 0.42]);
  if (c.breed === "tiger") for (let i = 0; i < 5; i++) block(g, dark, [0, 0.95, 0.3 - i * 0.24], [0.6, 0.3, 0.07], [0, 0, 0]);
  if (c.breed === "leopard" || c.breed === "hyena") for (let i = 0; i < 12; i++) g.add(G.ball(6), { color: dark, at: [((i % 3) - 1) * 0.22, 1.05 - (i % 2) * 0.12, 0.45 - Math.floor(i / 3) * 0.3], scale: 0.12 });
  if (c.breed !== "hyena" && c.breed !== "dog") block(g, dark, [0, 1.08, 0.2], [0.2, 0.06, 0.6]);
  const tail = c.cat ? [[0, 0.95, -0.62], [0, 1.0, -1.1], [0, 1.25, -1.45]] : [[0, 0.95, -0.6], [0, 1.0, -0.95], [0, 0.85, -1.25]];
  g.add(noodle(tail as [number, number, number][], (t) => (c.cat ? 0.06 : 0.14 * (1 - t * 0.5)), 10, 7), { color: c.breed === "lion" ? fur : c.breed === "dog" ? fur : dark });
  if (c.breed === "lion") g.add(G.ball(8), { color: dark, at: [0, 1.25, -1.48], scale: 0.18 });
}
/** One leg from the hip at the origin down to the paw. */
export function paw(g: Sculpt, c: Coat): void {
  block(g, c.fur, [0, -0.3, 0], [0.17, 0.62, 0.2]);
  block(g, c.belly, [0, -0.62, 0.05], [0.2, 0.1, 0.26]);
}
