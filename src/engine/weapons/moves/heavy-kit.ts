import { Color, Group, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { matter, type MatterOptions } from "../../gfx/matter";
import { G, Sculpt, type PieceOptions, type V3 } from "../../gfx/sculpt";
import { look } from "../../looks/look";
import { piece } from "./gear-kit";
import { own } from "./props";
import { Y, type MoveStage } from "./stage";

type Skin = Omit<PieceOptions, "color" | "at" | "scale">;
export const STEEL = { color: "#c3cfe0", metal: 1, gloss: 1 }, IRON = { color: "#434b5e", metal: 0.6, gloss: 0.8 }, INK = { color: "#20232c", gloss: 0.6 };
export const GOLD = { color: "#ffc22a", metal: 1, gloss: 1 }, WOOD = { color: "#8a5428", gloss: 0.35 }, HAZARD = "#ffb400";

const slabs = new Map<string, BufferGeometry>();
/** A box with real measures, so its edges stay round however long it is. A sixth of the triangles of G.box. */
export function slab(x: number, y: number, z: number, r = 0.05): BufferGeometry {
  const key = `${x},${y},${z},${r}`;
  let g = slabs.get(key);
  if (!g) slabs.set(key, (g = new RoundedBoxGeometry(x, y, z, 1, Math.min(r, x * 0.45, y * 0.45, z * 0.45))));
  return g;
}
export const box = (g: Sculpt, color: string, at: V3, size: V3, o: Skin = {}, r?: number) => g.add(slab(...size, r), { gloss: 0.7, ...o, color, at });
/** A round bar around the axis that `rot` turns, upright without it. */
export const rod = (g: Sculpt, color: string, at: V3, r: number, len: number, o: Skin = {}, seg = 14) => g.add(G.rod(0.5, 0.5, seg), { gloss: 0.7, ...o, color, at, scale: [r * 2, len, r * 2] });
/** A bar from one point to another. */
export function strut(g: Sculpt, color: string, a: V3, b: V3, r: number, o: Skin = {}, seg = 8): void {
  const from = new Vector3(...a), way = new Vector3(...b).sub(from), long = way.length();
  g.add(G.rod(0.5, 0.5, seg), { gloss: 0.7, ...o, color, scale: [r * 2, long, r * 2] }, new Matrix4().compose(from.addScaledVector(way, 0.5), new Quaternion().setFromUnitVectors(Y, way.normalize()), new Vector3(1, 1, 1)));
}
/** Studs like on a brick. Few sides, there are many of them. Only the blocks look has them. */
export function knobs(g: Sculpt, color: string, at: V3, nx: number, nz: number, step: number): void {
  if (look.id !== "blocks") return;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) rod(g, color, [at[0] + (i - (nx - 1) / 2) * step, at[1] + step * 0.08, at[2] + (j - (nz - 1) / 2) * step], step * 0.31, step * 0.2, {}, 10);
}
/** Black and yellow blocks along x, z or y. */
export function hazard(g: Sculpt, at: V3, size: V3, n: number, axis: 0 | 1 | 2): void {
  for (let i = 0; i < n; i++) {
    const p: V3 = [...at], d: V3 = [...size];
    d[axis] = size[axis] / n;
    p[axis] += (i - (n - 1) / 2) * d[axis];
    box(g, i % 2 ? INK.color : HAZARD, p, d, {}, 0.02);
  }
}

/** People and giants: how big the machine is next to them. */
export const sizeOf = (s: MoveStage) => 0.72 + s.big * 0.95;
/** The element shines on every edge. */
export const shineOf = (s: MoveStage): MatterOptions => (s.r.el === "none" ? {} : { aura: 0.8, auraColor: s.tint });
/** Paint that takes on the color of the element. */
export const dye = (s: MoveStage, color: string, k = 0.6) => (s.r.el === "none" ? color : `#${new Color(color).lerp(new Color(s.tint), k).getHexString()}`);

/** Where it lands. Follows somebody who runs until `until`, then stays: what has crashed does not slide after anybody. */
export function follow(s: MoveStage, until: number) {
  const spot = { foot: s.foot(), mark: s.mark(), tall: 0 };
  spot.tall = spot.mark.y * 1.72;
  s.every.push(() => {
    if (s.t >= until) return;
    s.w.foot(spot.foot).setY(0);
    s.w.bossAim(spot.mark);
  });
  return spot;
}

/** The picture as a place: x to the right of the lens, z toward it. Taken once, so nothing turns with the camera. */
export function lens(s: MoveStage) {
  const right = new Vector3(1, 0, 0).applyQuaternion(s.w.camera.quaternion).setY(0).normalize(), near = new Vector3().crossVectors(right, Y);
  return {
    right, near, turn: Math.atan2(-right.z, right.x),
    at: (out: Vector3, base: Vector3, x: number, y: number, z: number) => out.copy(base).addScaledVector(right, x).addScaledVector(near, z).addScaledVector(Y, y),
  };
}

const seen = new Vector3(), up = new Vector3();
/** Next to a giant the lens looks down and what flies over the head is out of the picture. This lowers it until it shows. */
export function inView(s: MoveStage, p: Vector3, edge = 0.6): Vector3 {
  if (s.big < 0.9) return p;
  const { camera } = s.w, k = edge * Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
  seen.copy(p).applyMatrix4(camera.matrixWorldInverse);
  up.copy(Y).transformDirection(camera.matrixWorldInverse);
  const down = (seen.y + k * seen.z) / (up.y + k * up.z);
  if (seen.z < 0 && down > 0) p.y = Math.max(p.y - down, s.big * 1.6);
  return p;
}

/** The dark patch under something that hangs in the air: the oldest warning there is. */
export function shade(s: MoveStage): Group {
  const node = piece(s, (g) => void g.add(G.rod(0.5, 0.5, 28), { color: "#120d1c", scale: [2, 0.01, 2] }), { transparent: true, opacity: 0.42 });
  node.traverse((o) => (o.castShadow = false));
  return node;
}

/** Many of the same model in one draw call, each laid from a to b along its own +Z: chains, ropes, beams. */
export function strands(s: MoveStage, make: (g: Sculpt) => void, count: number, o: MatterOptions = {}, shadow = true) {
  const g = new Sculpt(), joint = new Object3D();
  make(g);
  const mesh = own(new InstancedMesh(g.geometry(), matter(o), count));
  mesh.geometry.addEventListener("dispose", () => mesh.dispose());
  mesh.castShadow = shadow;
  mesh.frustumCulled = false;
  s.root.add(mesh);
  return {
    mesh,
    set(i: number, a: Vector3, b: Vector3, wide: number, roll = 0) {
      joint.position.lerpVectors(a, b, 0.5);
      if (a.distanceToSquared(b) > 1e-8) joint.lookAt(b);
      joint.rotateZ(roll);
      joint.scale.set(wide, wide, Math.max(a.distanceTo(b), 0.0001));
      joint.updateMatrix();
      mesh.setMatrixAt(i, joint.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
/** Links that lie crosswise, one after the other. Turn every second one by a quarter. */
export const link = (color = "#59627a") => (g: Sculpt) => void g.add(G.ring(0.13), { color, metal: 0.8, gloss: 0.9, rot: [0, 90, 0], scale: [1.5, 0.82, 1] });
/** Not at full glow: that would turn red into pink. */
export const beam = (color: string) => (g: Sculpt) => void g.add(G.rod(0.5, 0.5, 10), { color, glow: 0.55, rot: [90, 0, 0] });

interface Scrap { node: Object3D; vel: Vector3; axis: Vector3; turn: number; low: number; size: number; still: boolean }
/** Pieces of something that broke: they fly, bounce on the floor and lie there until the end. */
export class Wreck {
  private list: Scrap[] = [];
  private bumps = 0;
  constructor(private s: MoveStage, private mat: string) {}
  /** `low` is how far the middle of the piece stays above the floor. */
  add(node: Object3D, vel: Vector3, low: number, turn = 7): void {
    this.s.root.attach(node);
    this.list.push({ node, vel, axis: new Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).normalize(), turn: turn * (0.6 + Math.random() * 0.8), low, size: node.scale.x, still: false });
  }
  step(dt: number, keep: number): void {
    for (const p of this.list) {
      if (!p.still) {
        p.vel.y -= 24 * dt;
        p.node.position.addScaledVector(p.vel, dt);
        p.node.rotateOnWorldAxis(p.axis, p.turn * dt);
        if (p.node.position.y < p.low) {
          p.node.position.y = p.low;
          if (p.vel.y < -5 && this.bumps++ < 3) {
            this.s.w.sound.hit(this.mat, 0.45);
            this.s.dust(p.node.position, 2, 3, 0.4);
          }
          p.still = Math.abs(p.vel.y) < 1.6;
          p.vel.set(p.vel.x * 0.55, p.vel.y * -0.36, p.vel.z * 0.55);
          p.turn *= 0.45;
        }
      }
      p.node.scale.setScalar(Math.max(p.size * keep, 0.0001));
    }
  }
}

/** Like thud, without a second white star: the ring draws one already, and two hide the rival. */
export function wham(s: MoveStage, at: Vector3, size: number, mat = "metal"): void {
  const { particles, sound, cam } = s.w;
  sound.smack(0.9 + size * 0.2);
  sound.hit(mat, 0.8 + size * 0.3);
  cam.shake(0.25 + size * 0.12);
  cam.kick(2 + size * 1.5);
  s.sparks(at, Math.round(8 + size * 4));
  s.dust(at.clone().setY(0.15), Math.round(3 + size * 2), 5 + size, 0.55);
  if (s.r.el !== "none") particles.element(s.r.el, at, Math.round(5 + size * 3), 1.1);
}
