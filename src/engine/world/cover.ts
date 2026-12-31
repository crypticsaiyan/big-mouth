import { Group, MathUtils, Mesh, Vector3, type BufferGeometry, type Material } from "three";
import { slim } from "../gfx/detail";
import { matter } from "../gfx/matter";
import { around } from "./around";

const RADIUS = 1.15;
const RING = 8.9;
/** Shots pass over a tall piece above this height. */
const TALL = 1.7;
/** How far feet may sink into a top and still stand on it. */
const SINK = 0.06;

export interface Block {
  shape: BufferGeometry;
  /** Where on the ring, and which way it lies. */
  angle: number;
  turn: number;
  /** A car is longer than it is wide: half the distance between the middles of its two round ends. */
  reach?: number;
  /** Meters from the middle of the arena, and how round and wide it is. */
  far?: number;
  wide?: number;
  /** Height of a low piece. People can jump on it and shoot over it. Without this it is taller than anybody. */
  top?: number;
  /** One material per piece, because each can turn to glass alone. It must allow transparency. */
  paint?: () => Material;
}

/** Four pieces, the same distance from every corner, so no side has an advantage when players face each other. */
export const corners = (make: (i: number) => Pick<Block, "shape" | "reach" | "paint">): Block[] =>
  [0, 1, 2, 3].map((i) => ({ angle: Math.PI / 4 + (i * Math.PI) / 2, turn: Math.PI / 4 + (i * Math.PI) / 2 + 0.45, ...make(i) }));

interface Stone {
  mesh: Mesh;
  at: Vector3;
  along: Vector3;
  wide: number;
  top: number;
  up: boolean;
  sink: number;
}

/** Big things inside the ring. They stop bodies and thrown things, and a boss can smash each one once. */
export class Cover {
  readonly root = new Group();
  /** In another world there are no carts to hide behind. */
  gone = false;
  private nearest = new Vector3();
  private stones: Stone[] = [];
  /** What lies there for two people, and for six. */
  private sets: { stones: Stone[]; root: Group }[];

  constructor(blocks: Block[], crowded: Block[] = blocks) {
    this.sets = (crowded === blocks ? [blocks] : [blocks, crowded]).map((list) => this.lay(list));
    this.widen(false);
  }

  /** Puts out the pieces for a crowd, or the usual ones. */
  widen(on: boolean): void {
    const set = (on && this.sets[1]) || this.sets[0]!;
    for (const s of this.sets) s.root.visible = s === set;
    this.stones = set.stones;
    this.reset();
  }

  private lay(blocks: Block[]): { stones: Stone[]; root: Group } {
    const root = new Group(), stones: Stone[] = [];
    for (const { shape, angle: a, turn, reach = 0, far = RING, wide = RADIUS, top = Infinity, paint } of blocks) {
      const mesh = slim(new Mesh(shape, paint?.() ?? matter({ transparent: true })));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.rotation.y = turn;
      const at = around(a, far);
      mesh.position.copy(at);
      root.add(mesh);
      stones.push({ mesh, at, along: new Vector3(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(reach), wide, top, up: true, sink: 0 });
    }
    this.root.add(root);
    return { stones, root };
  }

  reset(): void {
    for (const s of this.stones) {
      s.up = true;
      s.sink = 0;
      s.mesh.visible = true;
      s.mesh.position.copy(s.at);
    }
  }

  /** The nearest point on the middle line of a piece. */
  private heart(s: Stone, x: number, z: number): Vector3 {
    const long = s.along.lengthSq();
    const k = long ? MathUtils.clamp(((x - s.at.x) * s.along.x + (z - s.at.z) * s.along.z) / long, -1, 1) : 0;
    return this.nearest.copy(s.at).addScaledVector(s.along, k);
  }

  /** How high the ground is under these feet: the top of a low piece when they are above it, or the floor. */
  floor(feet: Vector3): number {
    if (this.gone) return 0;
    let high = 0;
    for (const s of this.stones) {
      if (!s.up || s.top <= high || feet.y < s.top - SINK) continue;
      const c = this.heart(s, feet.x, feet.z);
      if (Math.hypot(feet.x - c.x, feet.z - c.z) < s.wide + 0.2) high = s.top;
    }
    return high;
  }

  /** Pushes a body out of the stones. Returns true when it touched one. */
  block(body: Vector3, radius: number): boolean {
    if (this.gone) return false;
    let touched = false;
    for (const s of this.stones) {
      if (!s.up || body.y >= s.top - SINK) continue;
      const c = this.heart(s, body.x, body.z);
      const x = body.x - c.x, z = body.z - c.z, gap = Math.hypot(x, z), least = s.wide + radius;
      if (gap >= least || gap < 0.001) continue;
      body.x = c.x + (x / gap) * least;
      body.z = c.z + (z / gap) * least;
      touched = true;
    }
    return touched;
  }

  /** How far a shot gets on its way, 0 to 1. 1 means that nothing is in between. */
  stops(from: Vector3, to: Vector3): number {
    if (this.gone) return 1;
    const steps = Math.ceil(from.distanceTo(to) / 0.3), p = new Vector3();
    for (let i = 1; i < steps; i++) {
      p.lerpVectors(from, to, i / steps);
      if (p.y > TALL) continue;
      for (const s of this.stones) {
        if (!s.up || p.y > s.top) continue;
        const c = this.heart(s, p.x, p.z);
        if (Math.hypot(c.x - p.x, c.z - p.z) < s.wide * 0.92) return i / steps;
      }
    }
    return 1;
  }

  /** Breaks the first standing stone within reach and returns where it stood. */
  smash(x: number, z: number, reach: number): Vector3 | null {
    const s = this.stones.find((o) => {
      const c = this.heart(o, x, z);
      return o.up && Math.hypot(c.x - x, c.z - z) < o.wide + reach;
    });
    if (!s) return null;
    s.up = false;
    return s.at;
  }

  /** A stone between the lens and the hero turns to glass. */
  clear(lens: Vector3, hero: Vector3, dt: number): void {
    const x = hero.x - lens.x, z = hero.z - lens.z, long = Math.max(0.01, x * x + z * z);
    for (const s of this.stones) {
      // The lens looks over a low one.
      if (lens.y > s.top + 0.5) {
        (s.mesh.material as Material).opacity = 1;
        (s.mesh.material as Material).depthWrite = true;
        continue;
      }
      const k = MathUtils.clamp(((s.at.x - lens.x) * x + (s.at.z - lens.z) * z) / long, 0, 0.85);
      const near = Math.hypot(lens.x + x * k - s.at.x, lens.z + z * k - s.at.z);
      const m = s.mesh.material as Material;
      // One that the lens stands in or next to would fill the whole picture.
      const inside = Math.hypot(lens.x - s.at.x, lens.z - s.at.z) < 3.4;
      m.opacity = inside ? 0 : MathUtils.damp(m.opacity, near < 2.6 ? 0.1 : 1, 14, dt);
      m.depthWrite = m.opacity > 0.9;
    }
  }

  update(dt: number): void {
    for (const s of this.stones) {
      if (s.up || !s.mesh.visible) continue;
      s.sink += dt * 9;
      s.mesh.position.y = -s.sink;
      if (s.sink > 5) s.mesh.visible = false;
    }
  }
}
