import type { Matrix4 } from "three";
import type { Clay } from "../../gfx/clay";
import { G, Sculpt, type PieceOptions, type V3 } from "../../gfx/sculpt";

type Extra = Omit<PieceOptions, "at" | "color">;

/** Builds with bricks, joint by joint. A piece says where its middle is, how big it is and its color. */
export class Bricks {
  private made = new Map<string, Sculpt>();

  at(joint: string): Sculpt {
    let s = this.made.get(joint);
    if (!s) this.made.set(joint, (s = new Sculpt()));
    return s;
  }

  /** A block with soft edges. */
  box(joint: string, at: V3, [w, h, d]: V3, color: string, o: Extra & { r?: number } = {}, m?: Matrix4): this {
    const { r = Math.min(w, h, d) * 0.16, ...rest } = o;
    this.at(joint).add(G.box(r, w, h, d), { gloss: 0.5, ...rest, at, color }, m);
    return this;
  }

  /** The same block with round studs on top. */
  brick(joint: string, at: V3, [w, h, d]: V3, color: string, o: Extra & { r?: number; stud?: number } = {}, m?: Matrix4): this {
    const { stud = 0.34, ...rest } = o;
    this.box(joint, at, [w, h, d], color, rest, m);
    studs(this.at(joint), at, w, h, d, stud, color, m);
    return this;
  }

  rod(joint: string, at: V3, [w, h, d]: V3, color: string, o: Extra & { seg?: number } = {}, m?: Matrix4): this {
    const { seg = 24, ...rest } = o;
    this.at(joint).add(G.rod(0.5, 0.5, seg), { gloss: 0.5, ...rest, at, scale: [w, h, d], color }, m);
    return this;
  }

  ball(joint: string, at: V3, scale: V3 | number, color: string, o: Omit<Extra, "scale"> = {}, m?: Matrix4): this {
    this.at(joint).add(G.ball(18), { gloss: 0.5, ...o, at, scale, color }, m);
    return this;
  }

  clay(joints: Clay["joints"]): Clay {
    return { joints, parts: [...this.made].map(([joint, s]) => ({ joint, geometry: s.bury().geometry() })) };
  }
}

export function studs(s: Sculpt, [x, y, z]: V3, w: number, h: number, d: number, step: number, color: string, m?: Matrix4): void {
  const nx = Math.max(1, Math.round(w / step)), nz = Math.max(1, Math.round(d / step)), size = Math.min(w / nx, d / nz) * 0.62;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    s.add(G.rod(0.47, 0.5, 14), { at: [x - w / 2 + ((i + 0.5) * w) / nx, y + h / 2 + size * 0.13, z - d / 2 + ((k + 0.5) * d) / nz], scale: [size, size * 0.34, size], color, gloss: 0.5 }, m);
  }
}
