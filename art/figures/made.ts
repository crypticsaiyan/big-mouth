import type { Solid, V3 } from "../kit/sdf.ts";

export type Rgb = [number, number, number];
type Per<T> = T | ((p: V3, n: V3) => T);

export interface Look {
  color: Per<Rgb>;
  gloss?: Per<number>;
  metal?: Per<number>;
  glow?: Per<number>;
  /** Grid size and how far thinning may move the surface, in doll meters. */
  cell?: number;
  error?: number;
  /** Triangles to spend at most. Then `error` only stops the thinning when nothing would be lost earlier. */
  tris?: number;
  /** How much thinning cares about the direction of the surface. */
  bend?: number;
}
export interface Piece extends Look {
  name: string;
  joint: string;
  solid: Solid;
  /** The middle and half size of the cube to look for the surface in. */
  middle: V3;
  reach: number;
}

export const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = t < 0 ? 0 : t > 1 ? 1 : t;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
export const dim = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];

/** A figure in the making: pieces drawn at doll size (about two meters) in the space of the whole body, right limbs only. */
export class Made {
  readonly pieces: Piece[] = [];
  readonly joints: [name: string, parent: string | null, at: V3][];
  /** How much bigger than the doll it stands in the game. */
  readonly scale: number;

  constructor(scale: number, joints: [name: string, parent: string | null, at: V3][]) {
    this.scale = scale;
    this.joints = joints;
  }

  add(joint: string, name: string, solid: Solid, middle: V3, reach: number, look: Look): this {
    this.pieces.push({ joint, name, solid, middle, reach, ...look });
    return this;
  }

  /** Distance to anything near a point of the body, left limbs too. */
  around: Solid = (x, y, z) => {
    let d = 1;
    for (const p of this.pieces) for (const s of p.joint.endsWith("R") ? [1, -1] : [1]) {
      const far = Math.max(Math.abs(x * s - p.middle[0]), Math.abs(y - p.middle[1]), Math.abs(z - p.middle[2])) - p.reach;
      if (far < d) d = Math.min(d, p.solid(x * s, y, z));
    }
    return d;
  };
}
