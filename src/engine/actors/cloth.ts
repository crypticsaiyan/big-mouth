import { BufferAttribute, Group, Matrix4, Object3D, Quaternion, Skeleton, Vector3, type Bone, type Mesh, type SkinnedMesh } from "three";
import { copyOf } from "../gfx/detail";
import { bend, restOf } from "../gfx/skin";
import type { Rig } from "./rig";

export interface ClothSpec {
  joint: string;
  /** How strongly each row, from the top, wants to keep its place on the body. The last number counts for the rest. */
  hold: number[];
  /** Body parts it cannot pass through: a joint, the next joint, and the radius. */
  body: [from: string, to: string, radius: number][];
  gravity?: number;
}

const COLS = 5, ROWS = 8, STEP = 1 / 90;
/** Meters a second above which the cloth is carried along. */
const FAST = 7.5;
const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
const toBody = new Matrix4(), m = new Matrix4(), inv = new Matrix4(), one = new Vector3(1, 1, 1), q = new Quaternion();

/** A coat or cape as real cloth: a net of points that hang, swing and drag behind the body. The painted sheet follows the net. */
export class Cloth {
  readonly mesh: SkinnedMesh;
  private rest: Vector3[] = [];
  private now: Vector3[] = [];
  private old: Vector3[] = [];
  private points: Vector3[];
  private solid: { from: Group; to: Group; a: Vector3; axis: Vector3; lengthSq: number; radius: number; r: number }[];
  private bones: Object3D[] = [];
  private links: [number, number, number, number][] = [];
  private spare = 0;
  private time = Math.random() * 9;
  private last = new Vector3(NaN);

  constructor(private rig: Rig, stiff: Mesh, private spec: ClothSpec) {
    const geometry = copyOf(stiff.geometry);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const pos = geometry.getAttribute("position");
    const u = (x: number) => ((x - min.x) / (max.x - min.x)) * (COLS - 1), v = (y: number) => ((max.y - y) / (max.y - min.y)) * (ROWS - 1);
    // The net lies in the sheet: each knot takes the depth of the paint around it.
    const deep = Array.from({ length: COLS * ROWS }, () => [0, 0.0001]);
    for (let i = 0; i < pos.count; i++) {
      const cell = deep[Math.round(v(pos.getY(i))) * COLS + Math.round(u(pos.getX(i)))]!;
      cell[0]! += pos.getZ(i);
      cell[1]! += 1;
    }
    const mean = deep.reduce((s, x) => s + x[0]!, 0) / Math.max(1, deep.reduce((s, x) => s + x[1]!, 0));
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
      const [z, n] = deep[r * COLS + k]!;
      this.rest.push(new Vector3(min.x + ((max.x - min.x) * k) / (COLS - 1), max.y - ((max.y - min.y) * r) / (ROWS - 1), n! > 1 ? z! / n! : mean));
    }
    const index = new Uint16Array(pos.count * 4), weight = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = Math.min(u(pos.getX(i)), COLS - 1.001), y = Math.min(v(pos.getY(i)), ROWS - 1.001);
      const k = Math.floor(x), r = Math.floor(y), fx = x - k, fy = y - r;
      index.set([r * COLS + k, r * COLS + k + 1, (r + 1) * COLS + k, (r + 1) * COLS + k + 1], i * 4);
      weight.set([(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], i * 4);
    }
    geometry.setAttribute("skinIndex", new BufferAttribute(index, 4));
    geometry.setAttribute("skinWeight", new BufferAttribute(weight, 4));
    const at = restOf(rig, spec.joint);
    geometry.translate(at.x, at.y, at.z);

    const net = new Group();
    rig.root.add(net);
    const inverses = this.rest.map((_, i) => {
      const bone = new Object3D();
      bone.matrixAutoUpdate = false;
      net.add(bone);
      this.bones.push(bone);
      return this.frame(this.rest, i, new Matrix4()).premultiply(m.makeTranslation(at.x, at.y, at.z)).invert();
    });
    this.now = this.rest.map((p) => p.clone());
    this.old = this.rest.map((p) => p.clone());
    this.points = this.rest.map(() => new Vector3());
    this.solid = spec.body.map(([from, to, radius]) => ({ from: rig.get(from), to: rig.get(to), a: new Vector3(), axis: new Vector3(), lengthSq: 0, radius, r: 0 }));
    const link = (i: number, j: number, stiffness: number) => this.links.push([i, j, this.rest[i]!.distanceTo(this.rest[j]!), stiffness]);
    for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
      const i = r * COLS + k;
      if (k + 1 < COLS) link(i, i + 1, 0.9);
      if (r + 1 < ROWS) link(i, i + COLS, 1);
      if (k + 1 < COLS && r + 1 < ROWS) {
        link(i, i + COLS + 1, 0.35);
        link(i + 1, i + COLS, 0.35);
      }
      if (k + 2 < COLS) link(i, i + 2, 0.22);
      if (r + 2 < ROWS) link(i, i + COLS * 2, 0.16);
    }
    this.mesh = bend(geometry, stiff.material as never, new Skeleton(this.bones as Bone[], inverses));
    rig.root.add(this.mesh);
    stiff.removeFromParent();
  }

  /** The place and direction of the sheet at one knot. */
  private frame(points: Vector3[], i: number, out: Matrix4): Matrix4 {
    const r = Math.floor(i / COLS), k = i % COLS;
    a.copy(points[r * COLS + Math.min(k + 1, COLS - 1)]!).sub(points[r * COLS + Math.max(k - 1, 0)]!).normalize();
    b.copy(points[Math.max(r - 1, 0) * COLS + k]!).sub(points[Math.min(r + 1, ROWS - 1) * COLS + k]!);
    b.addScaledVector(a, -b.dot(a)).normalize();
    c.copy(a).cross(b);
    q.setFromRotationMatrix(out.makeBasis(a, b, c));
    return out.compose(points[i]!, q, one);
  }

  update(dt: number): void {
    const { root } = this.rig, joint = this.rig.get(this.spec.joint);
    // Only the joints touching the cloth need their world positions before the draw.
    joint.updateWorldMatrix(true, false);
    const scale = root.scale.z;
    const goal = this.points, solid = this.solid;
    for (let i = 0; i < goal.length; i++) goal[i]!.copy(this.rest[i]!).applyMatrix4(joint.matrixWorld);
    const moved = root.position.distanceTo(this.last);
    if (!(moved < 2.5)) this.now.forEach((p, i) => (p.copy(goal[i]!), this.old[i]!.copy(p)));
    else if (dt > 0 && moved > FAST * dt) {
      // In a dash or a leap the air comes along, or the coat would end up over the head.
      a.copy(root.position).sub(this.last).multiplyScalar(1 - (FAST * dt) / moved);
      this.now.forEach((p, i) => (p.add(a), this.old[i]!.add(a)));
    }
    this.last.copy(root.position);
    toBody.copy(joint.matrixWorld).invert();
    this.spare = Math.min(this.spare + dt, STEP * 6);
    for (const s of solid) {
      s.from.getWorldPosition(s.a);
      s.to.getWorldPosition(s.axis).sub(s.a);
      s.lengthSq = Math.max(s.axis.lengthSq(), 0.0001);
      s.r = s.radius * scale;
    }
    const { hold } = this.spec, drop = (this.spec.gravity ?? 16) * STEP * STEP;
    while (this.spare >= STEP) {
      this.spare -= STEP;
      this.time += STEP;
      const gust = (Math.sin(this.time * 1.3) + Math.sin(this.time * 3.1) * 0.5) * 1.1 * STEP * STEP;
      for (let i = 0; i < this.now.length; i++) {
        const p = this.now[i]!, o = this.old[i]!, r = Math.floor(i / COLS);
        a.copy(p).sub(o).multiplyScalar(0.982);
        o.copy(p);
        p.add(a);
        p.y -= drop;
        p.x += gust;
        p.z += gust * 0.6 * Math.sin(i);
        p.lerp(goal[i]!, hold[Math.min(r, hold.length - 1)]!);
      }
      for (let n = 0; n < 4; n++) {
        for (const link of this.links) {
          const i = link[0], j = link[1], rest = link[2], stiffness = link[3];
          const p = this.now[i]!, o = this.now[j]!;
          a.copy(o).sub(p);
          const long = a.length() || 0.0001;
          a.multiplyScalar(((long - rest * scale) / long) * 0.5 * stiffness);
          if (i >= COLS) p.add(a);
          if (j >= COLS) o.sub(a);
        }
        for (let k = 0; k < COLS; k++) this.now[k]!.copy(goal[k]!);
      }
      for (const p of this.now) {
        for (const s of solid) {
          const k = Math.min(1, Math.max(0, c.copy(p).sub(s.a).dot(s.axis) / s.lengthSq));
          d.copy(s.a).addScaledVector(s.axis, k);
          c.copy(p).sub(d);
          const gap = c.length();
          if (gap < s.r && gap > 0.0001) p.addScaledVector(c, (s.r - gap) / gap);
        }
        if (p.y < 0.04) p.y = 0.04;
      }
      // It hangs from the back: it may fly out behind, but never folds over the shoulders or to the front.
      for (let i = COLS; i < this.now.length; i++) {
        const p = this.now[i]!, rest = this.rest[i]!;
        a.copy(p).applyMatrix4(toBody);
        const down = this.rest[0]!.y - rest.y, z = Math.min(a.z, rest.z + down * 0.16), y = Math.min(a.y, this.rest[0]!.y - down * 0.12);
        if (z === a.z && y === a.y) continue;
        a.z = z;
        a.y = y;
        a.applyMatrix4(joint.matrixWorld);
        p.lerp(a, 0.5);
        this.old[i]!.lerp(p, 0.3);
      }
    }
    // Paused time still moves the cloth along with the body.
    inv.copy(root.matrixWorld).invert();
    const seen = this.points;
    for (let i = 0; i < seen.length; i++) seen[i]!.copy(this.now[i]!).applyMatrix4(inv);
    this.bones.forEach((bone, i) => {
      this.frame(seen, i, bone.matrix);
      bone.matrixWorldNeedsUpdate = true;
    });
  }
}
