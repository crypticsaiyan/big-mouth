import { Color, Group, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { matter, type MatterOptions } from "../../gfx/matter";
import { G, Sculpt, type PieceOptions, type V3 } from "../../gfx/sculpt";
import { wham } from "./heavy-kit";
import { own } from "./props";
import { Y, type MoveStage } from "./stage";

const brick = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
/** A toy brick with soft edges. `rot` in degrees. */
export function block(g: Sculpt, color: string, at: V3, scale: V3, rot: V3 = [0, 0, 0], glow = 0): void {
  g.add(brick, { color, at, scale, rot, glow, gloss: 0.45 });
}

/**
 * A place on the floor under the target: +Z looks at the hero, +X is the right of the picture.
 * It follows the target until `until`, then stays.
 */
export function anchor(s: MoveStage, until: number, size: number): Group {
  const root = new Group(), f = s.ahead();
  root.rotation.y = Math.atan2(-f.x, -f.z);
  root.scale.setScalar(size);
  s.root.add(root);
  const stick = () => s.w.foot(root.position).setY(0);
  stick();
  s.every.push(() => {
    if (s.t < until) stick();
  });
  return root;
}

/** One model many times in one draw call. Move `nodes` like any object, hang them in `rig`, then call `sync`. */
export function flock(parent: Object3D, make: (g: Sculpt) => void, count: number, o: MatterOptions = {}) {
  const g = new Sculpt();
  make(g);
  const mesh = own(new InstancedMesh(g.geometry(), matter(o), count));
  mesh.geometry.addEventListener("dispose", () => mesh.dispose());
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  const rig = new Group(), nodes = Array.from({ length: count }, () => new Object3D());
  rig.add(...nodes);
  return {
    mesh, rig, nodes,
    sync() {
      rig.updateMatrixWorld(true);
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, nodes[i]!.matrixWorld);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A cloud that hides somebody coming or going. */
export function poof(s: MoveStage, at: Vector3, size: number, color: string[] = ["#f4f1ff", "#cfc8e0", "#a79fbd"]): void {
  s.w.particles.burst({ at, bit: "puff", count: Math.round(5 + size * 4), color, speed: 4.5 * size, size: 0.62 * size, gravity: -1.5, drag: 4, grow: 1.7, life: 0.55 });
}

/** The blow of something big that came when called. */
export function land(s: MoveStage, at: Vector3, weight: number, mat = "flesh"): void {
  s.w.impact(0.04, true);
  wham(s, at, weight, mat);
  s.w.particles.ring(s.foot().setY(0.08), 2.4 + weight * 1.2 + s.big * 2, s.tint, 0.4);
}

/** Splits damage in shares that add up to exactly one. */
export const shares = (n: number, first: number) => Array.from({ length: n }, (_, i) => (i < n - 1 ? first : 1 - first * (n - 1)));

const turn = new Quaternion(), way = new Vector3();
/** A cone from its base to its tip. */
export function spike(g: Sculpt, color: string, base: V3, tip: V3, r: number, o: Omit<PieceOptions, "color"> = {}): void {
  const from = new Vector3(...base);
  way.set(...tip).sub(from);
  const long = way.length();
  g.add(G.cone(7), { gloss: 0.8, ...o, color, scale: [r * 2, long, r * 2] }, new Matrix4().compose(from.addScaledVector(way, 0.5), turn.setFromUnitVectors(Y, way.normalize()), new Vector3(1, 1, 1)));
}

/** Between two colors. */
export const mix = (a: string, b: string, k: number) => `#${new Color(a).lerp(new Color(b), k).getHexString()}`;
