import { CylinderGeometry, Group, Mesh } from "three";
import { matter } from "../../gfx/matter";
import { G, Sculpt } from "../../gfx/sculpt";
import { picture } from "../../gfx/textures";
import { BEND, SCREEN } from "../../world/screen";
import { painted } from "./buildings";

/** The round corner house that carries the wall. */
export function houseOfScreen(): Group {
  const group = new Group();
  const { y, z, wide, tall } = SCREEN;
  const s = new Sculpt();
  const frame = "#241d3d";
  const at = (a: number, r: number) => [Math.sin(a) * r, Math.cos(a) * r + z - BEND] as const;
  const half = wide / BEND / 2;
  for (let i = 0; i <= 24; i++) {
    const a = -half + (i / 24) * half * 2, [px, pz] = at(a, BEND - 0.1);
    for (const h of [y - tall / 2 - 0.35, y + tall / 2 + 0.35]) s.add(G.box(0.02), { at: [px, h, pz], rot: [0, (a * 180) / Math.PI, 0], scale: [wide / 24 + 0.06, 0.75, 0.9], color: frame });
    if (i % 3 === 0) s.add(G.ball(8), { at: [px, y + tall / 2 + 1, pz], scale: 0.5, color: "#ffd9a0", glow: 1 });
  }
  for (const side of [-1, 1]) {
    const [px, pz] = at(side * (half + 0.01), BEND - 0.1);
    s.add(G.box(0.02), { at: [px, y, pz], rot: [0, side * half * 57.3, 0], scale: [0.8, tall + 1.4, 0.9], color: frame });
  }
  s.add(G.rod(0.5, 0.5, 40), { at: [0, y + tall / 2 + 1.5, z - 15], scale: [36, 1.2, 28], color: "#2f2650" });
  s.add(G.rod(0.3, 0.5, 8), { at: [0, y + tall / 2 + 9, z - 15], scale: [1.2, 15, 1.2], color: "#3b3260" });
  s.add(G.ball(10), { at: [0, y + tall / 2 + 16.8, z - 15], scale: 1, color: "#ff3a2e", glow: 1 });
  const solid = s.build(matter(), false);
  group.add(solid);
  // Office floors around and under the screen, bent the same way.
  const wall = (from: number, to: number, bottom: number, top: number, v0: number, v1: number, repeat: number) => {
    const g = new CylinderGeometry(BEND - 0.6, BEND - 0.6, top - bottom, 24, 1, true, from, to - from);
    const uv = g.getAttribute("uv");
    const tone = new Float32Array(uv.count).fill(0.9);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeat, v0 + uv.getY(i) * (v1 - v0));
    g.setAttribute("aTone", new (uv.constructor as new (a: Float32Array, n: number) => typeof uv)(tone, 1));
    const mesh = new Mesh(g, painted(picture("facade_2", false, true)));
    mesh.position.set(0, (top + bottom) / 2, z - BEND);
    group.add(mesh);
  };
  const edge = half + 0.13;
  wall(-edge, edge, 0, y - tall / 2, 0, 0.245, 3);
  wall(-edge, edge, y - tall / 2, y + tall / 2 + 1, 0.4, 0.96, 2);
  return group;
}
