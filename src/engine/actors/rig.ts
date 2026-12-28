import { Group, Object3D, Vector3 } from "three";

export type Pose = Record<string, [rx: number, ry: number, rz: number, px?: number, py?: number, pz?: number]>;
export type Ease = "in" | "out" | "inOut" | "back" | "snap" | "linear";
export type Key = [time: number, pose: Pose, ease?: Ease];
export interface Clip {
  keys: Key[];
  loop?: boolean;
  /** Seconds to return to idle afterwards. */
  release?: number;
  /** The clip moves the legs itself. Otherwise they stay on the ground and follow the hips. */
  legs?: boolean;
}

/** A joint that follows late and swings past, like a real arm. `f` is how quick it is, `z` how soon it settles. */
export interface Loose {
  f: number;
  z: number;
}

const D = Math.PI / 180;
const EASE: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => t * t * (3 - 2 * t),
  back: (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2),
  snap: (t) => 1 - Math.pow(1 - t, 6),
};

interface Joint {
  node: Group;
  rest: [number, number, number, number, number, number];
  /** Current animated offset from rest: rotation (radians), then position. */
  now: number[];
  from: number[];
  extra: number[];
  parent: string | null;
  loose: Loose | null;
  /** Rotation shown on screen and its speed, when loose. */
  shown: [number, number, number];
  speed: [number, number, number];
}

/** Tiny keyframe player over named joints. Poses are offsets from rest, in degrees and units. */
export class Rig {
  readonly root = new Group();
  private joints = new Map<string, Joint>();
  private clip: Clip | null = null;
  private time = 0;
  private stage = -1;
  private releasing = 0;
  private releaseFor = 0.3;
  /** Layered on top every frame: breathing, wobble, looking around. */
  idle: (t: number, add: (joint: string, values: number[]) => void) => void = () => {};

  joint(name: string, parent: Object3D | string, at: [number, number, number], ...children: Object3D[]): Group {
    const node = new Group();
    node.position.set(...at);
    for (const c of children) node.add(c);
    (typeof parent === "string" ? this.get(parent) : parent).add(node);
    this.joints.set(name, { node, rest: [0, 0, 0, ...at], now: [0, 0, 0, 0, 0, 0], from: [0, 0, 0, 0, 0, 0], extra: [0, 0, 0, 0, 0, 0], parent: typeof parent === "string" ? parent : null, loose: null, shown: [0, 0, 0], speed: [0, 0, 0] });
    return node;
  }

  get names(): string[] {
    return [...this.joints.keys()];
  }
  parentOf(name: string): string | null {
    return this.joints.get(name)!.parent;
  }
  has(name: string): boolean {
    return this.joints.has(name);
  }
  /** Place in the parent when nothing moves. */
  restAt(name: string): Vector3 {
    const { rest } = this.joints.get(name)!;
    return new Vector3(rest[3], rest[4], rest[5]);
  }
  loosen(joints: Record<string, Loose>): void {
    for (const [name, loose] of Object.entries(joints)) if (this.joints.has(name)) this.joints.get(name)!.loose = loose;
  }
  /** True while a clip moves the legs. */
  get legs() {
    return this.clip?.legs ?? false;
  }

  get(name: string): Group {
    const j = this.joints.get(name);
    if (!j) throw new Error(`no joint ${name}`);
    return j.node;
  }

  get playing() {
    return this.clip !== null;
  }

  play(clip: Clip): void {
    this.clip = clip;
    this.time = 0;
    this.stage = 0;
    this.releasing = 0;
    this.capture();
  }

  stop(release = 0.3): void {
    this.clip = null;
    this.releaseFor = release;
    this.releasing = release;
    // After a pirouette nobody unwinds: whole turns are forgotten.
    for (const j of this.joints.values()) j.now[1] = j.now[1]! - Math.round(j.now[1]! / (Math.PI * 2)) * Math.PI * 2;
    this.capture();
  }

  private capture() {
    for (const j of this.joints.values()) for (let i = 0; i < 6; i++) j.from[i] = j.now[i]!;
  }

  private add = (name: string, values: number[]) => {
    const extra = this.joints.get(name)?.extra;
    if (extra) for (let i = 0; i < values.length; i++) extra[i]! += values[i]!;
  };

  update(dt: number, t: number): void {
    if (this.clip) {
      this.time += dt;
      const { keys } = this.clip;
      while (this.clip && this.stage < keys.length && this.time >= keys[this.stage]![0]) {
        this.apply(keys[this.stage]![1], 1);
        this.capture();
        this.stage++;
        if (this.stage >= keys.length) {
          if (this.clip.loop) {
            this.stage = 0;
            this.time = 0;
          } else this.stop(this.clip.release ?? 0.35);
        }
      }
      if (this.clip) {
        const key = keys[this.stage]!;
        const start = this.stage ? keys[this.stage - 1]![0] : 0;
        const k = (this.time - start) / Math.max(key[0] - start, 0.0001);
        this.apply(key[1], EASE[key[2] ?? "inOut"](Math.min(Math.max(k, 0), 1)));
      }
    } else if (this.releasing > 0) {
      this.releasing = Math.max(0, this.releasing - dt);
      this.apply({}, EASE.inOut(1 - this.releasing / this.releaseFor));
    }

    for (const j of this.joints.values()) j.extra.fill(0);
    this.idle(t, this.add);
    const slices = Math.min(12, Math.ceil(dt * 120));
    for (const j of this.joints.values()) {
      const v = j.extra;
      for (let i = 0; i < 6; i++) v[i] = j.rest[i]! + j.now[i]! + v[i]! * (i < 3 ? D : 1);
      if (j.loose && slices) {
        const w = j.loose.f * Math.PI * 2, h = dt / slices;
        for (let i = 0; i < 3; i++) {
          const goal = v[i]!;
          for (let n = 0; n < slices; n++) {
            j.speed[i]! += ((goal - j.shown[i]!) * w * w - 2 * j.loose.z * w * j.speed[i]!) * h;
            j.shown[i]! += j.speed[i]! * h;
          }
        }
        j.node.rotation.set(...j.shown);
      } else if (j.loose) j.node.rotation.set(...j.shown);
      else j.node.rotation.set(v[0]!, v[1]!, v[2]!);
      j.node.position.set(v[3]!, v[4]!, v[5]!);
    }
  }

  private apply(pose: Pose, k: number) {
    for (const [name, j] of this.joints) {
      const target = pose[name];
      for (let i = 0; i < 6; i++) {
        const goal = (target?.[i] ?? 0) * (i < 3 ? D : 1);
        j.now[i] = j.from[i]! + (goal - j.from[i]!) * k;
      }
    }
  }
}
