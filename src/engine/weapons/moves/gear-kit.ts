import { Group, Vector3, type Object3D } from "three";
import { matter, type MatterOptions } from "../../gfx/matter";
import { G, Sculpt } from "../../gfx/sculpt";
import { look } from "../../looks/look";
import { own } from "./props";
import { clamp01, type MoveStage } from "./stage";

/** One baked model under the stage, freed with it. */
export function piece(s: MoveStage, make: (g: Sculpt) => void, o: MatterOptions = {}): Group {
  const g = new Sculpt();
  make(g);
  const node = own(g.build(matter(o)));
  s.root.add(node);
  return node;
}

/** More of the same model. Copies share geometry and material. */
export function copies(s: MoveStage, proto: Group, count: number): Group[] {
  return Array.from({ length: count }, (_, i) => {
    const node = i ? proto.clone() : proto;
    s.root.add(node);
    return node;
  });
}

export const ease = (k: number) => {
  const x = clamp01(k);
  return x * x * (3 - 2 * x);
};
/** Grows past its size and settles, like a toy that pops out of the box. */
export const pop = (k: number) => {
  const x = clamp01(k);
  return 1 - Math.pow(1 - x, 3) + Math.sin(x * Math.PI) * 0.18;
};

/** Lays a model that is one meter long along +Z from `a` to `b`. */
export function span(node: Object3D, a: Vector3, b: Vector3, thick: number, over = 1.15): void {
  const far = a.distanceTo(b);
  node.position.lerpVectors(a, b, 0.5);
  if (far > 1e-5) node.lookAt(b);
  node.scale.set(thick, thick, Math.max(far * over, 0.001));
}

/** LEGO studs on top of a box at height y, in a grid of nx by nz. Only the blocks look has them. */
export function studs(g: Sculpt, color: string, at: [number, number, number], nx: number, nz: number, step: number, size = 0.62): void {
  if (look.id !== "blocks") return;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
    g.add(G.rod(0.5, 0.5, 12), { color, gloss: 0.7, at: [at[0] + (i - (nx - 1) / 2) * step, at[1] + step * 0.1, at[2] + (j - (nz - 1) / 2) * step], scale: [step * size, step * 0.22, step * size] });
}

/** A point on a Catmull-Rom path through `p`, reached at the times `at`. */
export function path(p: Vector3[], at: number[], t: number, out = new Vector3()): Vector3 {
  let i = 0;
  while (i < at.length - 2 && t > at[i + 1]!) i++;
  const u = clamp01((t - at[i]!) / (at[i + 1]! - at[i]!)), a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!;
  const u2 = u * u, u3 = u2 * u;
  return out.set(0, 0, 0)
    .addScaledVector(a, -0.5 * u3 + u2 - 0.5 * u)
    .addScaledVector(b, 1.5 * u3 - 2.5 * u2 + 1)
    .addScaledVector(c, -1.5 * u3 + 2 * u2 + 0.5 * u)
    .addScaledVector(d, 0.5 * u3 - 0.5 * u2);
}

/** Blows that should feel like a heavy thing arrived. */
export function thud(s: MoveStage, at: Vector3, size: number, mat = "metal"): void {
  const { particles, sound, cam } = s.w;
  sound.smack(0.9 + size * 0.2);
  sound.hit(mat, 0.8 + size * 0.3);
  cam.shake(0.25 + size * 0.12);
  cam.kick(2 + size * 1.5);
  particles.impact(at, 0.8 + size * 0.45, s.tint);
  s.sparks(at, Math.round(8 + size * 4));
  s.dust(s.foot().setY(0.15), Math.round(3 + size * 2), 5 + size, 0.55);
  if (s.r.el !== "none") particles.element(s.r.el, at, Math.round(5 + size * 3), 1.1);
}
