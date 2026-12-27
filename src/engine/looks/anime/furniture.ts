import { Group, InstancedMesh, Matrix4, type BufferGeometry } from "three";
import { matter } from "../../gfx/matter";
import { G, matrixOf, noodle, Sculpt, type V3 } from "../../gfx/sculpt";
import type { Roof } from "./buildings";

const STEEL = "#8b88a6", DARK = "#2a2440", RED = "#e0342f", CREAM = "#f3e6d2", GLOW = "#ffd9a0", CYAN = "#35d6e8";
const place = (angle: number, r: number, turn = 0, y = 0) => matrixOf([Math.sin(angle) * r, y, Math.cos(angle) * r], [0, (angle * 180) / Math.PI + turn, 0]);

/** Steel crowd barrier, 2.4 meters wide. */
function barrier(): BufferGeometry {
  const s = new Sculpt();
  for (const y of [0.22, 1.12]) s.add(G.rod(0.5, 0.5, 8), { at: [0, y, 0], rot: [0, 0, 90], scale: [0.06, 2.3, 0.06], color: STEEL });
  for (let i = 0; i <= 10; i++) s.add(G.rod(0.5, 0.5, 6), { at: [-1.15 + i * 0.23, 0.67, 0], scale: [i % 10 ? 0.032 : 0.07, 0.9, i % 10 ? 0.032 : 0.07], color: STEEL });
  for (const x of [-0.85, 0.85]) s.add(G.box(0.02), { at: [x, 0.05, 0], scale: [0.08, 0.08, 0.7], color: DARK });
  s.add(G.box(0.02), { at: [0, 0.74, -0.03], scale: [0.9, 0.34, 0.03], color: RED });
  return s.geometry();
}

function lamp(): BufferGeometry {
  const s = new Sculpt();
  s.add(G.rod(0.4, 0.5, 10), { at: [0, 0.3, 0], scale: [0.5, 0.6, 0.5], color: DARK });
  s.add(G.rod(0.4, 0.5, 8), { at: [0, 3.4, 0], scale: [0.17, 6, 0.17], color: DARK });
  s.add(G.rod(0.5, 0.5, 8), { at: [0, 6.25, 0], rot: [0, 0, 90], scale: [0.09, 1.5, 0.09], color: DARK });
  for (const x of [-0.72, 0.72]) {
    s.add(G.rod(0.32, 0.5, 6), { at: [x, 6.0, 0], rot: [180, 0, 0], scale: [0.5, 0.62, 0.5], color: GLOW, glow: 1 });
    s.add(G.cone(6), { at: [x, 6.44, 0], scale: [0.7, 0.3, 0.7], color: DARK });
  }
  // A cloth banner in the colors of the show.
  s.add(G.box(0.02), { at: [0, 4.6, -0.42], scale: [0.03, 1.7, 0.66], color: RED });
  s.add(G.box(0.02), { at: [0, 4.6, -0.42], scale: [0.034, 0.32, 0.5], color: CREAM });
  return s.geometry();
}

function tree(): BufferGeometry {
  const s = new Sculpt();
  s.add(G.rod(0.35, 0.5, 8), { at: [0, 1.5, 0], scale: [0.5, 3, 0.5], color: "#3a2438" });
  for (const [x, z, tilt] of [[0.5, 0.2, -28], [-0.5, -0.1, 30], [0.1, -0.5, 8]] as const) s.add(G.rod(0.3, 0.5, 6), { at: [x, 3.2, z], rot: [z * 40, 0, tilt], scale: [0.26, 1.6, 0.26], color: "#3a2438" });
  // Dark heaps inside, single leaves outside: lighter toward the sky, orange where the street lights them from below.
  const heaps: [number, number, number, number][] = [[0, 4.9, 0, 1.25], [1.25, 4.3, 0.3, 0.95], [-1.2, 4.4, 0.2, 1], [0.2, 4.2, 1.1, 0.95], [-0.2, 4.3, -1.1, 0.95], [0.5, 5.5, 0.4, 0.85], [-0.6, 5.4, -0.2, 0.85]];
  for (const [i, [x, y, z, r]] of heaps.entries()) {
    s.add(G.gem(1), { at: [x, y, z], rot: [i * 40, i * 70, 0], scale: r * 1.9, color: "#123c44" });
    for (let k = 0; k < 34; k++) {
      const up = 1 - (2 * (k + 0.5)) / 34, a = k * 2.39996 + i, flat = Math.sqrt(1 - up * up);
      const high = up * 0.7 + (y - 4.6) * 0.5 + Math.sin(k * 7.3 + i) * 0.3;
      s.add(G.gem(0), { at: [x + Math.cos(a) * flat * r, y + up * r * 0.9, z + Math.sin(a) * flat * r], rot: [k * 47, k * 81, k * 29], scale: [0.62, 0.16, 0.4], color: high > 0.75 ? "#8fd68a" : high > 0.3 ? "#46a983" : high > -0.35 ? "#227269" : up < -0.6 ? "#a8583a" : "#18525a" });
    }
  }
  return s.geometry();
}

/** Same thing in many places, one draw call. */
function repeat(g: BufferGeometry, at: Matrix4[], shadow = false): InstancedMesh {
  const mesh = new InstancedMesh(g, matter(), at.length);
  at.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.castShadow = shadow;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

export const FENCE = 18.7;

export function furniture(roofs: Roof[]): Group {
  const group = new Group();
  const around = (n: number, r: number, turn = 0, off = 0) => Array.from({ length: n }, (_, i) => place(((i + off) / n) * Math.PI * 2, r, turn));
  group.add(repeat(barrier(), around(48, FENCE)), repeat(lamp(), around(12, 26.4, 90, 0.5)), repeat(tree(), around(12, 28.2, 0, 0.12)));

  const s = new Sculpt();
  // Traffic lights on long arms over the four crossings.
  for (let i = 0; i < 4; i++) {
    const m = place((i / 4) * Math.PI * 2 + 0.5, 19.4, 0);
    s.add(G.rod(0.4, 0.5, 8), { at: [0, 3.6, 0], scale: [0.24, 7.2, 0.24], color: DARK }, m);
    s.add(G.rod(0.5, 0.5, 8), { at: [2.1, 7, 0], rot: [0, 0, 90], scale: [0.13, 4.4, 0.13], color: DARK }, m);
    s.add(G.box(0.1), { at: [3.7, 6.9, -0.1], scale: [1.7, 0.62, 0.34], color: "#3b3458" }, m);
    [["#5b2030", 0], ["#5c4a22", 0], ["#3dffb0", 1]].forEach(([color, glow], k) => s.add(G.ball(12), { at: [3.18 + k * 0.52, 6.9, -0.28], scale: [0.42, 0.42, 0.16], color: color as string, glow: glow as number }, m));
  }
  // What stands on roofs: water tanks, antennas, air conditioners.
  roofs.forEach((r, i) => {
    const m = matrixOf([r.x, r.y, r.z], [0, (r.turn * 180) / Math.PI, 0]);
    s.add(G.box(0.02), { at: [0, 0.2, 0], scale: [r.wide * 0.99, 0.3, r.deep * 0.99], color: "#2c2347" }, m);
    s.add(G.box(0.05), { at: [r.wide * 0.22, 1.4, 1], scale: [3.2, 2.2, 2.6], color: "#4a3d68" }, m);
    if (i % 2) {
      s.add(G.rod(0.5, 0.5, 14), { at: [-r.wide * 0.22, 3.1, 0], scale: [2.6, 2.5, 2.6], color: "#7a5b78" }, m);
      s.add(G.cone(14), { at: [-r.wide * 0.22, 4.75, 0], scale: [2.9, 0.9, 2.9], color: "#3a2f58" }, m);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) s.add(G.rod(), { at: [-r.wide * 0.22 + x * 0.9, 0.95, z * 0.9], scale: [0.14, 1.9, 0.14], color: DARK }, m);
    } else {
      s.add(G.rod(0.3, 0.5, 6), { at: [-r.wide * 0.2, 4, 0], scale: [0.22, 8, 0.22], color: DARK }, m);
      for (const y of [4.2, 5.4, 6.6]) s.add(G.rod(), { at: [-r.wide * 0.2, y, 0], rot: [0, 0, 90], scale: [0.08, 2.6 - (y - 4) * 0.5, 0.08], color: DARK }, m);
      s.add(G.ball(8), { at: [-r.wide * 0.2, 8.1, 0], scale: 0.4, color: RED, glow: 1 }, m);
    }
  });
  // Power lines sag between the lamps.
  for (let i = 0; i < 12; i += 1) {
    const a = ((i + 0.5) / 12) * Math.PI * 2, b = ((i + 1.5) / 12) * Math.PI * 2, r = 26.4;
    const p = (t: number, y: number): V3 => [(Math.sin(a) * (1 - t) + Math.sin(b) * t) * r, y - Math.sin(t * Math.PI) * 0.9, (Math.cos(a) * (1 - t) + Math.cos(b) * t) * r];
    for (const y of [7.6, 8.1]) s.add(noodle([p(0, y), p(0.25, y), p(0.5, y), p(0.75, y), p(1, y)], 0.028, 12, 4), { color: "#1b1430" });
    // Paper lanterns in the colors of the show.
    for (let k = 1; k < 6; k++) {
      const [x, y, z] = p(k / 6, 7.55);
      s.add(G.ball(10), { at: [x, y - 0.42, z], scale: [0.62, 0.78, 0.62], color: k % 2 ? "#ff5a3c" : "#ffe3b0", glow: 0.85 });
      s.add(G.rod(), { at: [x, y - 0.05, z], scale: [0.22, 0.1, 0.22], color: DARK });
    }
  }
  const mesh = s.build(matter(), false);
  mesh.children[0]!.frustumCulled = false;
  group.add(mesh);
  return group;
}

/** The elevated line behind the big screen, and the train that uses it now and then. */
export class Railway {
  readonly root = new Group();
  private train: Group;

  constructor() {
    const s = new Sculpt();
    s.add(G.box(0.01), { at: [0, 9.2, 0], scale: [260, 1.5, 7], color: "#3f4a6c" });
    s.add(G.box(0.01), { at: [0, 10.3, 3.4], scale: [260, 0.9, 0.2], color: "#565f86" });
    for (let i = -8; i <= 8; i++) {
      s.add(G.box(0.02), { at: [i * 14, 4.3, 0], scale: [1.4, 8.6, 5], color: "#343c5c" });
      s.add(G.rod(0.5, 0.5, 6), { at: [i * 14 + 7, 13, 3], scale: [0.22, 7, 0.22], color: DARK });
      s.add(G.rod(0.5, 0.5, 6), { at: [i * 14 + 7, 16, 0], rot: [90, 0, 0], scale: [0.16, 6.4, 0.16], color: DARK });
    }
    s.add(G.box(0.01), { at: [0, 15.4, 0], scale: [260, 0.07, 0.07], color: "#1b1430" });
    this.root.add(s.build(matter(), false));
    const t = new Sculpt();
    for (let car = 0; car < 5; car++) {
      const x = car * 15.4;
      t.add(G.box(0.06), { at: [x, 12, 0], scale: [14.8, 3.4, 3.2], color: "#cfd2e6" });
      t.add(G.box(0.02), { at: [x, 11, 1.62], scale: [14.7, 0.42, 0.06], color: RED });
      t.add(G.box(0.05), { at: [x, 13.9, 0], scale: [13, 0.5, 2.4], color: "#6b6f92" });
      for (let k = 0; k < 7; k++) t.add(G.box(0.05), { at: [x - 6 + k * 2, 12.55, 1.62], scale: [1.5, 1.2, 0.08], color: k % 3 === 1 ? CYAN : "#ffe2a4", glow: 0.9 });
    }
    this.train = t.build(matter(), false);
    this.root.add(this.train);
    this.root.position.set(0, 0, -74);
    this.root.traverse((o) => (o.frustumCulled = false));
  }

  update(t: number): void {
    // One pass every 26 seconds, from the left, then from the right.
    const lap = t / 26, k = (lap % 1) * 26;
    const way = Math.floor(lap) % 2 ? -1 : 1;
    this.train.position.x = way * (-190 + k * 34);
    this.train.visible = Math.abs(this.train.position.x) < 185;
  }
}
