import type { BufferGeometry } from "three";
import { cutout, G, matrixOf, poly, Sculpt } from "../../gfx/sculpt";

/** A taxi that lost an earlier fight: nose crushed, hood open, one wheel gone. It lies along X, front toward +X. */
export function taxi(): BufferGeometry {
  const s = new Sculpt();
  const lie = matrixOf([0, 0.02, 0], [3, 0, -4]);
  const body = "#ff7a1c", deep = "#e2540e", dark = "#231a3c", glass = "#4aa9c9", cream = "#fff0d8", steel = "#c9c6dc";
  const W = 1.72, side = W / 2;
  // Lower body with wheel arches cut out of it.
  s.add(cutout((p) => {
    p.moveTo(-1.98, 0.5); p.lineTo(-1.9, 0.34); p.lineTo(-1.72, 0.32); p.absarc(-1.2, 0.36, 0.5, Math.PI, 0, true); p.lineTo(0.72, 0.3);
    p.absarc(1.22, 0.36, 0.5, Math.PI, 0, true); p.lineTo(1.86, 0.36); p.lineTo(1.92, 0.62); p.lineTo(1.8, 0.92); p.lineTo(1.0, 1.06); p.lineTo(-1.62, 1.08); p.lineTo(-1.98, 0.98); p.closePath();
  }, W - 0.12, 0.06), { at: [0, 0, 0], color: body }, lie);
  // Glass house, then the roof and the posts around it.
  s.add(poly([[-1.5, 1.04], [-1.06, 1.66], [0.36, 1.68], [0.98, 1.02]], W - 0.3, 0.03), { at: [0, 0, 0], color: glass, metal: 1, gloss: 1 }, lie);
  s.add(poly([[-1.16, 1.62], [-1.02, 1.74], [0.32, 1.76], [0.44, 1.62]], W - 0.16, 0.05), { at: [0, 0, 0], color: cream }, lie);
  for (const z of [-side + 0.1, side - 0.1]) {
    for (const [a, b] of [[-1.56, -1.12], [-0.42, -0.4], [1.0, 0.38]] as const) s.add(poly([[a - 0.07, 1.04], [b - 0.06, 1.66], [b + 0.07, 1.66], [a + 0.09, 1.04]], 0.05, 0.02), { at: [0, 0, z], color: body }, lie);
    const out = Math.sign(z);
    // Checker band, door lines, handles.
    for (let i = 0; i < 22; i++) s.add(G.box(0.01), { at: [-0.62 + Math.floor(i / 2) * 0.12, 0.72 + ((i + Math.floor(i / 2)) % 2) * 0.11, z + out * 0.105], scale: [0.115, 0.105, 0.02], color: (i % 2) ? dark : cream }, lie);
    for (const x of [-0.7, -0.4 + 0.02, 0.72]) s.add(G.box(0.01), { at: [x, 0.72, z + out * 0.104], scale: [0.025, 0.7, 0.02], color: deep }, lie);
    for (const x of [-0.55, 0.52]) s.add(G.box(0.03), { at: [x, 0.95, z + out * 0.12], scale: [0.2, 0.05, 0.05], color: steel, metal: 1 }, lie);
    s.add(G.box(0.06), { at: [0.86, 1.14, z + out * 0.2], scale: [0.12, 0.18, 0.24], color: body }, lie);
  }
  for (const z of [-0.74, 0.74]) for (const x of [-1.2, 1.22]) {
    if (x > 0 && z > 0) continue;
    s.add(G.rod(0.5, 0.5, 20), { at: [x, 0.38, z], rot: [90, 0, 0], scale: [0.8, 0.26, 0.8], color: dark }, lie);
    s.add(G.rod(0.5, 0.5, 14), { at: [x, 0.38, z * 1.13], rot: [90, 0, 0], scale: [0.46, 0.12, 0.46], color: steel, metal: 1 }, lie);
    s.add(G.rod(0.5, 0.5, 8), { at: [x, 0.38, z * 1.2], rot: [90, 0, 0], scale: [0.16, 0.08, 0.16], color: dark }, lie);
  }
  // The crushed front: open hood, engine, hanging bumper, one eye still lit.
  s.add(G.box(0.1), { at: [1.4, 0.98, 0], scale: [0.72, 0.24, 1.2], color: dark }, lie);
  for (const z of [-0.36, 0, 0.36]) s.add(G.rod(0.5, 0.5, 10), { at: [1.4, 1.12, z], rot: [0, 0, 12], scale: [0.2, 0.2, 0.2], color: steel, metal: 1 }, lie);
  s.add(G.box(0.05), { at: [1.16, 1.42, 0], rot: [0, 0, 62], scale: [0.98, 0.07, 1.56], color: body }, lie);
  s.add(G.box(0.06), { at: [1.93, 0.72, 0], scale: [0.08, 0.2, 0.86], color: dark }, lie);
  for (let i = 0; i < 5; i++) s.add(G.box(0.01), { at: [1.98, 0.72, -0.32 + i * 0.16], scale: [0.04, 0.17, 0.03], color: steel, metal: 1 }, lie);
  s.add(G.ball(14), { at: [1.9, 0.74, -0.62], scale: [0.16, 0.26, 0.3], color: "#fff6cf", glow: 0.9 }, lie);
  s.add(G.ball(14), { at: [1.88, 0.74, 0.62], scale: [0.12, 0.24, 0.28], color: "#8d86a8" }, lie);
  s.add(G.box(0.08), { at: [2.0, 0.4, 0.06], rot: [9, 6, 0], scale: [0.16, 0.18, 1.8], color: steel, metal: 1 }, lie);
  s.add(G.box(0.08), { at: [-2.0, 0.5, 0], scale: [0.14, 0.18, 1.7], color: steel, metal: 1 }, lie);
  for (const z of [-0.66, 0.66]) s.add(G.box(0.05), { at: [-1.99, 0.8, z], scale: [0.08, 0.2, 0.3], color: "#ff2a2a", glow: 0.9 }, lie);
  s.add(G.box(0.07), { at: [-0.3, 1.88, 0], scale: [0.26, 0.22, 0.72], color: "#fff3b8", glow: 0.9 }, lie);
  // The missing wheel and pieces of the hood on the road.
  s.add(G.rod(0.5, 0.5, 20), { at: [1.5, 0.14, 1.36], rot: [6, 0, 4], scale: [0.8, 0.26, 0.8], color: dark });
  s.add(G.rod(0.5, 0.5, 14), { at: [1.5, 0.25, 1.36], rot: [6, 0, 4], scale: [0.46, 0.1, 0.46], color: steel, metal: 1 });
  for (let i = 0; i < 5; i++) s.add(G.box(0.02), { at: [2.1 + (i % 3) * 0.22, 0.05, -0.9 + i * 0.42], rot: [8, i * 50, 5], scale: [0.26, 0.05, 0.17], color: i % 2 ? body : steel });
  return s.geometry();
}

/** Two vending machines back to back, lit, one kicked open. */
export function machines(): BufferGeometry {
  const s = new Sculpt();
  const cans = ["#ff4a3c", "#35d6e8", "#ffd23f", "#7ae06a", "#ffffff", "#ff8fc0"];
  for (const side of [-1, 1]) {
    const m = matrixOf([side * 0.12, 0, side * 0.5], [0, side > 0 ? 0 : 180, side * 2.5]);
    s.add(G.box(0.05), { at: [0, 1.3, 0], scale: [1.62, 2.6, 0.95], color: side > 0 ? "#e0342f" : "#2d63d8" }, m);
    s.add(G.box(0.02), { at: [0, 1.75, 0.46], scale: [1.4, 1.35, 0.06], color: "#dff6ff", glow: 0.75 }, m);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) s.add(G.rod(0.5, 0.5, 8), { at: [-0.56 + i * 0.225, 1.32 + row * 0.43, 0.52], scale: [0.15, 0.27, 0.1], color: cans[(i + row * 2) % 6]! }, m);
    s.add(G.box(0.02), { at: [0, 0.55, 0.47], scale: [1.1, 0.3, 0.05], color: "#1b1430" }, m);
    s.add(G.box(0.02), { at: [0.55, 0.88, 0.48], scale: [0.2, 0.26, 0.05], color: "#c9c6dc", metal: 1 }, m);
  }
  s.add(G.box(0.04), { at: [0, 0.06, 0], scale: [2, 0.12, 2.1], color: "#3a3156" });
  return s.geometry();
}
