import { BackSide, Color, Fog, Frustum, Group, InstancedMesh, Matrix4, Mesh, ShaderMaterial, SphereGeometry, Vector3, type BufferGeometry, type PerspectiveCamera, type Scene, type Sphere } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { size, slim } from "../../gfx/detail";
import { matter } from "../../gfx/matter";
import { daylight } from "../../gfx/shading/soft";
import { G, matrixOf, Sculpt, bevel, slices, stud, trim, type V3 } from "../../gfx/sculpt";
import { Cover, type Block } from "../../world/cover";
import { EchoScreen, SCREEN } from "../../world/screen";
import { CROWDED, grown, SIZE } from "../../world/size";
import { World } from "../../world/world";
import { studs as roundStuds } from "./bricks";
import { BrickPeople } from "./people";
import { baseplate } from "./plate";

const RED = "#ee3b34", YELLOW = "#ffc21f", BLUE = "#2f7fe0", GREEN = "#3fb84f", WHITE = "#f6f7f9", ORANGE = "#ff8a2b", GLASS = "#8fdcff", GRAY = "#aab4c2", INK = "#23202e", TRUNK = "#8a5a33";
const HAZE = new Color("#bfe7ff");
const SUN: V3 = [11, 19, 13];
const ROWS = Array.from({ length: 5 }, (_, i) => ({ r: SIZE.fence + 1.9 + i * 1.3, y: 0.5 + i * 0.62 }));
const DEG = Math.PI / 180;
/** Drawn from near to far, so that what is hidden costs nothing: fighters, floor, stands, houses, hills, sky. */
const GROUND = 1, STANDS = 2, HOUSES = 3, LAST = 4;
/** Top of the bricks to jump on. Below the height that gets feet over an attack along the floor, so nobody is safe up there. */
const LOW = 0.72;
/** Four streets leave the ring, the stands stay open there. The north one ends at the big screen. */
const street = (a: number) => Math.abs(((((a / DEG) % 90) + 135) % 90) - 45) < 9;

type Extra = { rot?: V3; glow?: number };
/** Scenery is seen from across the street, so its bricks are simple ones. */
const bevelled = (s: Sculpt, at: V3, size: V3, color: string, r = 0.05, extra: Extra = {}) => s.add(bevel(Math.min(r, Math.min(...size) * 0.45), ...size), { at, color, gloss: 0.4, ...extra });
const studs = (s: Sculpt, [x, y, z]: V3, w: number, h: number, d: number, step: number, color: string, seg = 9) => {
  const nx = Math.max(1, Math.round(w / step)), nz = Math.max(1, Math.round(d / step)), size = Math.min(w / nx, d / nz) * 0.62;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) s.add(stud(seg), { at: [x - w / 2 + ((i + 0.5) * w) / nx, y + h / 2 + size * 0.13, z - d / 2 + ((k + 0.5) * d) / nz], scale: [size, size * 0.34, size], color, gloss: 0.5 });
};
const plate = (s: Sculpt, at: V3, size: V3, color: string, step = 0.8) => {
  box(s, at, size, color);
  studs(s, at, ...size, step, color);
};
const sharp = (s: Sculpt, at: V3, size: V3, color: string, _r?: number, extra: Extra = {}) => s.add(bevel(0, ...size), { at, color, gloss: 0.4, ...extra });
const box = bevelled;
/** What lies in the ring is seen from close by. */
const nearBox = (s: Sculpt, at: V3, size: V3, color: string, r = 0.05, extra: Extra = {}) => s.add(G.box(Math.min(r, Math.min(...size) * 0.45), ...size), { at, color, gloss: 0.4, ...extra });
const nearPlate = (s: Sculpt, at: V3, size: V3, color: string, step = 0.8) => {
  nearBox(s, at, size, color);
  roundStuds(s, at, ...size, step, color);
};

/** Corners of the room in which every camera stays, up to where somebody with wings can take it. */
const EYES = Array.from({ length: 16 }, (_, i) => new Vector3(Math.sin((i * Math.PI) / 4) * 28, i < 8 ? 0.1 : 24, Math.cos((i * Math.PI) / 4) * 28));

/** A town house, five kinds. Front to +z, one unit is one meter. */
function house(kind: number, far = false): BufferGeometry {
  const s = new Sculpt(), box: typeof sharp = far ? sharp : bevelled, plate = (at: V3, size: V3, color: string, step: number) => {
    box(s, at, size, color);
    studs(s, at, ...size, step, color, far ? 7 : 9);
  };
  const [wall, trim, roof, tall, wide] = ([[RED, WHITE, "#4a5568", 9, 9], [YELLOW, BLUE, BLUE, 12, 8], ["#4aa8f0", WHITE, ORANGE, 8, 10], ["#ff9fb8", WHITE, "#8a4fc8", 11, 8], ["#fff0d0", GREEN, RED, 10, 9]] as const)[kind]!;
  box(s, [0, tall / 2, 0], [wide, tall, 7], wall, 0.04);
  plate([0, 0.35, 0.1], [wide + 0.6, 0.7, 7.6], GRAY, 1);
  // Shop floor: door, awning, big window.
  box(s, [-wide * 0.26, 1.9, 3.55], [1.9, 2.9, 0.3], trim).add(G.ball(8), { at: [-wide * 0.26 + 0.6, 1.8, 3.78], scale: 0.24, color: YELLOW });
  box(s, [-wide * 0.26, 2.2, 3.62], [1.2, 1.4, 0.3], GLASS);
  box(s, [wide * 0.18, 2.1, 3.55], [wide * 0.46, 2.3, 0.3], trim);
  box(s, [wide * 0.18, 2.1, 3.62], [wide * 0.4, 1.9, 0.3], GLASS);
  const n = Math.round(wide);
  for (let i = 0; i < n; i++) box(s, [(i - (n - 1) / 2) * (wide / n), 3.75, 4.1], [wide / n, 0.24, 1.5], i % 2 ? WHITE : trim === WHITE ? RED : trim, 0.05, { rot: [18, 0, 0] });
  for (let floor = 0; floor < Math.floor((tall - 4.6) / 2.4) + 1; floor++) {
    const y = 5.6 + floor * 2.5;
    if (y + 1 > tall) break;
    for (const x of [-1, 0, 1]) {
      box(s, [x * wide * 0.31, y, 3.52], [1.75, 1.75, 0.26], trim);
      box(s, [x * wide * 0.31, y, 3.6], [1.4, 1.4, 0.24], GLASS);
      box(s, [x * wide * 0.31, y, 3.7], [0.12, 1.4, 0.12], trim).add(G.box(0.05, 1.9, 0.22, 0.5), { at: [x * wide * 0.31, y - 0.98, 3.75], color: trim });
      if ((x + floor + kind) % 2) for (const k of [-0.5, 0, 0.5]) box(s, [x * wide * 0.31 + k, y - 0.72, 3.84], [0.34, 0.34, 0.3], k ? GREEN : RED, 0.08);
    }
    for (const side of [-1, 1]) for (const z of [-1.7, 1.5]) {
      box(s, [side * (wide / 2 + 0.02), y, z], [0.26, 1.7, 1.5], trim);
      box(s, [side * (wide / 2 + 0.1), y, z], [0.22, 1.35, 1.15], GLASS);
    }
  }
  box(s, [0, tall + 0.05, 0], [wide + 0.5, 0.5, 7.5], trim);
  if (kind % 2) {
    // Stepped gable.
    for (let i = 0; i < 4; i++) plate([0, tall + 0.7 + i * 0.8, 0], [wide - i * 1.9, 0.8, 7 - i * 0.2], roof, 0.95);
    box(s, [wide * 0.28, tall + 2.6, -1.6], [1, 2.6, 1], RED);
  } else {
    plate([0, tall + 0.55, 0], [wide, 0.6, 7], roof, 1);
    for (let i = 0; i < n; i += 2) box(s, [(i - (n - 1) / 2) * (wide / n), tall + 1.1, 3.4], [wide / n, 0.7, 0.6], trim);
    s.add(G.rod(0.5, 0.5, 16), { at: [-wide * 0.22, tall + 2.1, -0.8], scale: [2.4, 2.4, 2.4], color: trim }).add(G.cone(16), { at: [-wide * 0.22, tall + 3.8, -0.8], scale: [2.8, 1.1, 2.8], color: RED });
  }
  return s.bury().geometry();
}

function tree(round: boolean): BufferGeometry {
  const s = new Sculpt();
  box(s, [0, 1.1, 0], [0.8, 2.2, 0.8], TRUNK, 0.08);
  if (round) {
    // Big soft edges show against the sky, so these stay round.
    nearBox(s, [0, 3.5, 0], [3.2, 2.6, 3.2], "#46bb48", 0.3);
    nearBox(s, [0.9, 4.6, 0.5], [2, 1.7, 2], "#5fd055", 0.25);
    nearBox(s, [-1, 4.3, -0.5], [1.8, 1.8, 1.8], "#3aa744", 0.25);
    for (const [x, y, z] of [[1.5, 3.4, 0.9], [-0.7, 3.1, 1.65], [0.6, 4.1, 1.55], [-1.6, 3.9, 0.3]] as const) nearBox(s, [x, y, z], [0.42, 0.42, 0.42], RED, 0.1);
    studs(s, [0.9, 4.6, 0.5], 2, 1.7, 2, 0.7, "#5fd055");
    studs(s, [-1, 4.3, -0.5], 1.8, 1.8, 1.8, 0.7, "#3aa744");
  } else for (let i = 0; i < 4; i++) plate(s, [0, 2.4 + i * 1.05, 0], [3.4 - i * 0.8, 1, 3.4 - i * 0.8], i % 2 ? "#3aa744" : "#2f9440", 0.75);
  return s.bury().geometry();
}

function lamp(): BufferGeometry {
  const s = new Sculpt();
  box(s, [0, 0.3, 0], [0.8, 0.6, 0.8], INK, 0.08);
  s.add(G.rod(0.5, 0.5, 10), { at: [0, 3, 0], scale: [0.24, 5.2, 0.24], color: "#3b4152" });
  box(s, [0, 5.6, 0], [0.8, 0.9, 0.8], "#fff3c0", 0.1, { glow: 0.6 });
  plate(s, [0, 6.15, 0], [1.1, 0.24, 1.1], RED, 0.5);
  box(s, [0, 4.1, 0.06], [0.08, 1.5, 0.9], BLUE, 0.03);
  box(s, [0, 4.1, 0.06], [0.1, 0.34, 0.66], WHITE, 0.03);
  return s.bury().geometry();
}

/** The stands: rings of bricks, one color per row. */
function stands(): BufferGeometry {
  const s = new Sculpt(), colors = [BLUE, WHITE, RED, WHITE, YELLOW];
  ROWS.forEach(({ r, y }, row) => {
    const n = 88;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      if (street(a)) continue;
      const w = ((Math.PI * 2 * (r + 0.65)) / n) * 1.0;
      box(s, [Math.sin(a) * r, y / 2, Math.cos(a) * r], [w, y, 1.32], (i + row) % 6 === 0 ? GRAY : colors[row]!, 0.05, { rot: [0, a / DEG, 0] });
    }
  });
  return s.bury().geometry();
}

/** The low wall around the ring, 2.4 meters each. */
function fence(): BufferGeometry {
  const s = new Sculpt();
  for (let i = 0; i < 3; i++) {
    box(s, [(i - 1) * 0.81, 0.3, 0], [0.8, 0.58, 0.55], i % 2 ? WHITE : RED, 0.05);
    plate(s, [(i - 1) * 0.81, 0.78, 0], [0.8, 0.36, 0.55], i % 2 ? RED : WHITE, 0.4);
  }
  return s.bury().geometry();
}

/** A pile of giant bricks to hide behind. */
function pile(): BufferGeometry {
  const s = new Sculpt();
  nearPlate(s, [-0.1, 0.4, 0.05], [2.1, 0.8, 1.7], RED, 0.52);
  nearPlate(s, [0.15, 1.2, -0.1], [1.6, 0.76, 1.6], YELLOW, 0.52);
  nearPlate(s, [-0.2, 1.95, 0], [1.55, 0.72, 1.05], BLUE, 0.52);
  nearPlate(s, [0.25, 2.55, 0.05], [0.8, 0.46, 0.8], GREEN, 0.4);
  return s.bury().geometry();
}
function car(): BufferGeometry {
  const s = new Sculpt();
  nearBox(s, [0, 0.75, 0], [4, 0.8, 1.9], YELLOW, 0.14);
  nearBox(s, [-0.15, 1.45, 0], [2.1, 0.75, 1.65], GLASS, 0.12);
  nearPlate(s, [-0.15, 1.92, 0], [2.2, 0.22, 1.75], YELLOW, 0.52);
  nearBox(s, [-0.15, 2.22, 0], [0.9, 0.3, 0.4], "#fff3b0", 0.06, { glow: 0.6 });
  for (const x of [-1.3, 1.25]) for (const z of [-0.86, 0.86]) s.add(G.rod(0.5, 0.5, 20), { at: [x, 0.45, z], rot: [90, 0, 0], scale: [0.9, 0.42, 0.9], color: INK }).add(G.rod(0.5, 0.5, 14), { at: [x, 0.45, z], rot: [90, 0, 0], scale: [0.46, 0.48, 0.46], color: WHITE });
  for (let i = 0; i < 10; i++) for (const z of [-0.96, 0.96]) nearBox(s, [(i - 4.5) * 0.36, i % 2 ? 0.92 : 0.74, z], [0.35, 0.17, 0.05], INK, 0.01);
  for (const z of [-0.6, 0.6]) {
    nearBox(s, [2.0, 0.82, z], [0.1, 0.3, 0.38], "#fff3b0", 0.04, { glow: 0.7 });
    nearBox(s, [-2.0, 0.82, z], [0.1, 0.26, 0.34], RED, 0.04, { glow: 0.4 });
  }
  nearBox(s, [2.02, 0.5, 0], [0.16, 0.24, 1.8], GRAY, 0.05);
  return s.bury().geometry();
}

/** Knee-high bricks, lying around: something to jump on. */
function slab(long: boolean): BufferGeometry {
  const s = new Sculpt();
  if (long) {
    nearPlate(s, [0, LOW / 2 - 0.02, 0], [3.9, LOW - 0.04, 1.95], GREEN, 0.5);
    for (const x of [-1, 0, 1]) nearBox(s, [x * 1.25, LOW / 2 - 0.02, 0], [0.7, LOW * 0.42, 1.98], WHITE, 0.03);
  } else {
    nearPlate(s, [0, LOW * 0.25, 0], [2.2, LOW * 0.5, 2.2], WHITE, 0.55);
    nearPlate(s, [0, LOW * 0.75 - 0.02, 0], [1.96, LOW * 0.5, 1.96], ORANGE, 0.5);
  }
  return s.bury().geometry();
}

let shapes: Record<"taxi" | "tower" | "long" | "small", BufferGeometry> | null = null;
const pieces = () => (shapes ??= { taxi: car(), tower: pile(), long: slab(true), small: slab(false) });

/** What stands in the ring. Turned half around it looks the same, so both players find the same things in the same places. */
export function blocks(): Block[] {
  const { taxi, tower, long, small } = pieces(), half = (b: Block): Block[] => [b, { ...b, angle: b.angle + Math.PI, turn: b.turn + Math.PI }];
  return [
    ...half({ shape: taxi, angle: 45 * DEG, turn: 71 * DEG, far: 11.2, reach: 0.95 }),
    ...half({ shape: tower, angle: 135 * DEG, turn: 161 * DEG, far: 10.6 }),
    ...half({ shape: long, angle: 82 * DEG, turn: 24 * DEG, far: 6.6, reach: 0.95, wide: 1, top: LOW }),
    ...half({ shape: small, angle: 158 * DEG, turn: 12 * DEG, far: 12.6, wide: 1.05, top: LOW }),
  ];
}

/** The same things for six, on two circles between their places: everybody has a car on one side and a pile on the other. */
export function crowded(): Block[] {
  const { taxi, tower, long, small } = pieces(), thrice = (b: Block): Block[] => [0, 120, 240].map((a) => ({ ...b, angle: b.angle + a * DEG, turn: b.turn + a * DEG }));
  return [
    ...thrice({ shape: taxi, angle: 30 * DEG, turn: 56 * DEG, far: 15.4, reach: 0.95 }),
    ...thrice({ shape: tower, angle: 90 * DEG, turn: 116 * DEG, far: 15.1 }),
    ...thrice({ shape: long, angle: 90 * DEG, turn: 32 * DEG, far: 7.8, reach: 0.95, wide: 1, top: LOW }),
    ...thrice({ shape: small, angle: 30 * DEG, turn: 44 * DEG, far: 7.8, wide: 1.05, top: LOW }),
  ];
}

function cloud(kind: number): BufferGeometry {
  const s = new Sculpt();
  const lumps: [number, number, number, number, number, number][] = kind ? [[0, 0, 0, 14, 3, 6], [-2, 2.4, 0, 7, 2.6, 5], [3.4, 1.8, 0.6, 5, 2.2, 5]] : [[0, 0, 0, 18, 3, 7], [3, 2.6, 0, 9, 3, 6], [-4, 2.1, 0.5, 6, 2.4, 5.4], [3.6, 5, 0, 4, 2, 4]];
  for (const [x, y, z, w, h, d] of lumps) {
    box(s, [x, y, z], [w, h, d], "#ffffff", 0.3, { glow: 0.24 });
    studs(s, [x, y, z], w, h, d, 1.6, "#ffffff", 6);
  }
  return s.bury().geometry();
}

/** The land behind the town: stepped hills, two snow peaks, a rainbow and islands that hang in the air. */
function land(): BufferGeometry {
  // A hundred meters away a sloped edge is thinner than a pixel.
  const s = new Sculpt(), box: typeof sharp = sharp, plate = (at: V3, size: V3, color: string, step: number) => {
    sharp(s, at, size, color);
    studs(s, at, ...size, step, color, 7);
  };
  const hill = (a: number, r: number, w: number, steps: number, peak = false) => {
    const x = Math.sin(a * DEG) * r, z = Math.cos(a * DEG) * r;
    for (let i = 0; i < steps; i++) {
      const k = 1 - i / steps, h = peak ? w * 0.1 : w * 0.07;
      const color = peak ? (i > steps * 0.62 ? "#ffffff" : i % 2 ? "#7fa3dc" : "#6f93d0") : i === 0 ? "#4fae48" : i % 2 ? "#6ccb52" : "#5cbd4c";
      plate([x + Math.sin(i * 2.1) * w * 0.05, h * (i + 0.5), z + Math.cos(i * 1.7) * w * 0.05], [w * k, h, w * k * 0.9], color, w * 0.11);
    }
  };
  for (const [a, r, w, n] of [[18, 118, 46, 5], [52, 126, 60, 6], [84, 112, 44, 5], [112, 130, 64, 6], [141, 120, 48, 5], [-20, 124, 54, 6], [-50, 114, 44, 5], [-79, 128, 62, 6], [-108, 116, 50, 5], [-138, 126, 58, 6]] as const) hill(a, r, w, n);
  hill(158, 215, 74, 9, true);
  hill(-150, 230, 84, 10, true);
  hill(38, 220, 78, 9, true);
  hill(-92, 230, 84, 9, true);
  const bow = [RED, ORANGE, YELLOW, GREEN, BLUE, "#8a4fc8"];
  bow.forEach((color, band) => {
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * Math.PI, r = 74 - band * 3;
      box(s, [-34 + Math.cos(a) * r, Math.sin(a) * r - 4, -168], [8.2, 3, 3], color, 0.2, { rot: [0, 0, a / DEG + 90], glow: 0.3 });
    }
  });
  for (const [a, r, y, w] of [[150, 84, 40, 15], [-146, 78, 47, 12], [62, 88, 44, 16], [-64, 84, 38, 13], [8, 92, 42, 14]] as const) {
    const x = Math.sin(a * DEG) * r, z = Math.cos(a * DEG) * r;
    plate([x, y, z], [w, 2, w * 0.8], "#6ccb52", 1.7);
    for (let i = 1; i < 5; i++) box(s, [x + Math.sin(i * 3) * 0.8, y - i * 1.9, z], [w * (0.86 - i * 0.18), 2, w * (0.7 - i * 0.14)], i % 2 ? "#a5713f" : "#8f5f34", 0.1);
    box(s, [x + w * 0.2, y + 2.4, z], [0.9, 3, 0.9], TRUNK);
    box(s, [x + w * 0.2, y + 5, z], [4, 3.4, 4], "#46bb48", 0.3);
    box(s, [x - w * 0.22, y + 2.4, z], [3.6, 3, 3.4], y > 41 ? RED : YELLOW);
    for (let i = 0; i < 3; i++) box(s, [x - w * 0.22, y + 4.3 + i * 0.8, z], [4.2 - i * 1.4, 0.8, 4], BLUE);
  }
  return s.bury().geometry();
}

/** The house around the video wall. */
function theater(): Group {
  const s = new Sculpt(), { y, z, wide, tall } = SCREEN, w = wide + 2.6, bottom = y - tall / 2, top = y + tall / 2;
  box(s, [0, bottom / 2, z - 4.2], [w + 3, bottom, 7], RED, 0.05);
  box(s, [0, y, z - 6.4], [w + 3, tall + 2, 4], "#cf2f2b", 0.05);
  for (const x of [-1, 1]) {
    for (let i = 0; i < 9; i++) box(s, [x * (wide / 2 + 1), bottom - 0.4 + (i + 0.5) * ((tall + 1.6) / 9), z - 1], [2, (tall + 1.6) / 9, 4.4], i % 2 ? WHITE : YELLOW, 0.1);
    plate(s, [x * (wide / 2 + 1), top + 1.9, z - 1], [2.8, 1.2, 4.8], RED, 0.95);
    s.add(G.rod(0.5, 0.5, 14), { at: [x * (wide / 2 + 1), top + 5, z - 1], scale: [0.4, 5.4, 0.4], color: WHITE });
    box(s, [x * (wide / 2 + 1) + 1.6, top + 6.6, z - 1], [3, 1.8, 0.24], x > 0 ? BLUE : GREEN);
  }
  box(s, [0, bottom - 0.6, z - 1], [w - 1.8, 1.3, 4.4], YELLOW, 0.1);
  plate(s, [0, top + 0.9, z - 1], [w - 1, 1.5, 4.4], YELLOW, 1.2);
  for (let i = 0; i < 22; i++) s.add(G.ball(10), { at: [(i - 10.5) * 1.22, top + 0.9, z + 1.25], scale: 0.6, color: i % 2 ? "#fff3b0" : WHITE, glow: 1 });
  for (let i = 0; i < 22; i++) s.add(G.ball(10), { at: [(i - 10.5) * 1.22, bottom - 0.6, z + 1.25], scale: 0.52, color: i % 2 ? WHITE : "#fff3b0", glow: 1 });
  // A crown of steps, and the ticket hall under the screen.
  for (let i = 0; i < 4; i++) plate(s, [0, top + 2.3 + i * 1.3, z - 2.4], [17 - i * 4.2, 1.3, 4], i % 2 ? WHITE : RED, 1.2);
  for (let i = -2; i <= 2; i++) {
    box(s, [i * 4.6, 2.6, z - 0.7], [3.2, 4.4, 0.4], WHITE);
    box(s, [i * 4.6, 2.5, z - 0.55], [2.6, 3.8, 0.4], i % 2 ? GLASS : INK);
  }
  return new Group().add(slim(new Mesh(trim(s.bury().geometry(), EYES), matter())));
}

function sky(): Mesh {
  const mesh = new Mesh(new SphereGeometry(320, 32, 20), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: new Vector3(...SUN).normalize() } },
    vertexShader: "varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }",
    fragmentShader: /* glsl */ `varying vec3 vP; uniform vec3 uSun; void main(){ vec3 d = normalize(vP); float up = max(d.y, 0.); vec3 c = mix(vec3(.56,.83,1.), vec3(.12,.44,.96), pow(smoothstep(0., .75, up), .7)); c = mix(c, vec3(.03,.24,.78), smoothstep(.5, 1., up)); float s = max(dot(d, uSun), 0.); c += vec3(1.,.85,.5) * (pow(s, 24.) * .22 + smoothstep(.9965, .9975, s) * 1.6); gl_FragColor = vec4(c, 1.); }`,
  }));
  mesh.renderOrder = LAST + 1;
  mesh.frustumCulled = false;
  return mesh;
}

/** A whole town in bricks on a sunny day. */
export class BrickTown extends World {
  readonly crowd = new BrickPeople(ROWS, new Vector3(...SUN), HAZE, street);
  readonly screen = new EchoScreen();
  readonly cover: Cover;
  /** Everything around the ring. It can grow as a whole. */
  private town = new Group();
  private by = 1;
  private clouds: InstancedMesh[] = [];
  private floor = baseplate(300);
  private view = new Frustum();
  private projection = new Matrix4();
  private streets: { mesh: InstancedMesh; at: Matrix4[]; bounds: Sphere[]; grown: number[]; shown: number[]; /** Size of a pixel at the nearest one. */ near: number }[] = [];

  /** One paint for every kind of scenery. Drawing goes faster when the next thing needs no new paint. */
  private paints = { ring: matter(), many: matter(), walls: matter({ stone: true }) };

  constructor(scene: Scene) {
    super(scene, { color: "#fff1d6", power: 2.1, from: SUN, softness: 2 });
    daylight.uSkyTint.value.set("#a9c8ff");
    daylight.uFloorTint.value.set("#b39c96");
    daylight.uSunTint.value.set("#fff0d2");
    daylight.uAirTint.value.set("#d6f0ff");
    daylight.uPolish.value = 0.55;
    scene.fog = new Fog(HAZE, 80, 420);
    this.cover = new Cover(blocks(), crowded());
    // The whole width of the bigger ring has shadows when two people stand at its ends.
    const shade = this.sun.shadow.camera;
    shade.left = shade.bottom = -16.5;
    shade.right = shade.top = 16.5;
    shade.updateProjectionMatrix();
    this.screen.root.add(theater());

    const spin = (a: number, r: number, size = 1, turn = 0, y = 0) => matrixOf([Math.sin(a * DEG) * r, y, Math.cos(a * DEG) * r], [0, a + 180 + turn, 0], size);
    const homes: [kind: number, angle: number, r: number, size: number][] = [
      [0, 18, 39, 1], [1, 35, 40, 1.05], [2, 53, 40, 1], [3, 71, 39, 1], [4, 109, 39, 1], [0, 126, 41, 1.05], [1, 143, 44, 1.15], [3, -18, 39, 1.05], [2, -36, 40, 1], [4, -54, 40, 1.05], [1, -72, 39, 1], [0, -108, 39, 1], [2, -126, 41, 1.1], [3, -143, 44, 1.2],
      [1, 27, 56, 1.6], [3, 62, 56, 1.5], [4, 100, 57, 1.7], [0, 81, 58, 1.6], [2, 134, 60, 1.7], [3, 8, 58, 1.6], [4, -28, 56, 1.6], [0, -62, 56, 1.6], [1, -82, 58, 1.7], [2, -100, 57, 1.7], [4, -136, 60, 1.8], [2, -8, 58, 1.7],
    ];
    // The second row looks over the roofs of the first. It gets by with plain blocks.
    for (let k = 0; k < 5; k++) for (const far of [false, true]) this.repeat(house(k, far), homes.filter(([kind, , r]) => kind === k && r > 50 === far).map(([, a, r, size]) => spin(a, r, size)), true);
    const trees = Array.from({ length: 28 }, (_, i) => ({ a: (i + 0.5) * (360 / 28), r: SIZE.fence + 10.7 + (i % 3) * 0.5 })).filter(({ a }) => Math.abs(((a + 45) % 90) - 45) > 12 && Math.abs(a - 180) > 32);
    this.repeat(tree(true), trees.filter((_, i) => i % 2).map(({ a, r }, i) => spin(a, r, 0.95 + (i % 3) * 0.12, i * 90)));
    this.repeat(tree(false), trees.filter((_, i) => i % 2 === 0).map(({ a, r }, i) => spin(a, r, 1 + (i % 3) * 0.14, i * 90)));
    this.repeat(lamp(), [11, 79, 101, 169, 191, 259, 281, 349].map((a) => spin(a, SIZE.fence + 1.7, 1, 90)));
    for (const k of [0, 1]) {
      const at = Array.from({ length: 9 }, (_, i) => spin(i * 40 + k * 20, 120 + ((i * 37) % 60), 1 + (i % 3) * 0.35, 0, 44 + ((i * 29 + k * 17) % 38)));
      this.clouds.push(this.repeat(cloud(k), at, false, LAST));
    }
    // They surround the ring. In slices, those behind the lens stay out of the picture.
    const still = this.around(land(), LAST), seats = this.around(stands(), STANDS, matter());
    const plank = fence(), wall = this.around(mergeGeometries(Array.from({ length: 60 }, (_, i) => plank.clone().applyMatrix4(spin(i * 6, SIZE.fence))))!, STANDS);
    for (const mesh of seats.children) mesh.receiveShadow = true;
    this.floor.root.traverse((o) => (o as Mesh).isMesh && (o.renderOrder = GROUND));
    this.crowd.root.traverse((o) => (o as Mesh).isMesh && (o.renderOrder = STANDS));
    this.screen.root.traverse((o) => (o as Mesh).isMesh && (o.renderOrder = HOUSES));
    this.town.add(seats, wall, this.crowd.root, this.screen.root);
    this.root.add(sky(), this.floor.root, still, this.town, this.cover.root);
    // Nothing here moves by itself except clouds, and pieces of cover that sink.
    for (const part of [this.floor.root, still, seats, wall, this.crowd.root, this.screen.root]) part.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
  }

  private around(g: BufferGeometry, order: number, paint = this.paints.ring): Group {
    const all = new Group();
    for (const part of slices(trim(g, EYES), 12)) {
      const mesh = slim(new Mesh(part, paint));
      mesh.renderOrder = order;
      all.add(mesh);
    }
    return all;
  }

  private repeat(g: BufferGeometry, at: Matrix4[], bricks = false, order = HOUSES): InstancedMesh {
    const eyes = at.flatMap((m) => {
      const back = m.clone().invert();
      return EYES.map((e) => e.clone().applyMatrix4(back));
    });
    const mesh = new InstancedMesh(trim(g, eyes), bricks ? this.paints.walls : this.paints.many, at.length), grown = at.map((m) => m.getMaxScaleOnAxis());
    at.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    // One batch can surround the whole ring. Test its stationary pieces separately.
    if (order !== LAST) {
      const bounds = at.map((m) => mesh.geometry.boundingSphere!.clone().applyMatrix4(m));
      const street: (typeof this.streets)[number] = { mesh, at, bounds, grown, shown: at.map((_, i) => i), near: 0 };
      this.streets.push(street);
      slim(mesh, () => street.near);
    } else slim(mesh, (camera) => size(camera, 80));
    (order === LAST ? this.root : this.town).add(mesh);
    return mesh;
  }

  /** A bigger ring pushes the wall, the stands and the houses outward, as if the whole town were built larger. */
  override widen(on: boolean): void {
    const by = on ? CROWDED : 1, k = by / this.by;
    this.cover.widen(on);
    if (k === 1) return;
    this.by = by;
    this.size = grown(SIZE, by);
    this.town.scale.setScalar(by);
    this.floor.widen(on);
    this.crowd.widen(by);
    for (const street of this.streets) {
      street.grown = street.grown.map((g) => g * k);
      for (const b of street.bounds) {
        b.center.multiplyScalar(k);
        b.radius *= k;
      }
    }
  }

  override prepare(camera: PerspectiveCamera, level: number): void {
    super.prepare(camera, level);
    camera.updateMatrixWorld();
    this.view.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.floor.watch(camera, level, this.view);
    for (const street of this.streets) {
      const { mesh, at, bounds, grown, shown } = street;
      let count = 0, changed = false;
      street.near = Infinity;
      for (let i = 0; i < at.length; i++) {
        if (!this.view.intersectsSphere(bounds[i]!)) continue;
        street.near = Math.min(street.near, size(camera, camera.position.distanceTo(bounds[i]!.center) - bounds[i]!.radius) / grown[i]!);
        if (shown[count] !== i) {
          shown[count] = i;
          mesh.setMatrixAt(count, at[i]!);
          changed = true;
        }
        count++;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  protected live(_dt: number, t: number): void {
    this.clouds.forEach((c, i) => (c.rotation.y = t * (0.004 + i * 0.002)));
  }
}
