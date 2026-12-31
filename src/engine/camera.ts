import { MathUtils, PerspectiveCamera, Ray, Vector3 } from "three";
import { SIZE, type Size } from "./world/size";

export interface Shot {
  from: Vector3;
  to: Vector3;
  look: Vector3;
  lookTo?: Vector3;
  fov: number;
  fovTo?: number;
  /** Seconds */
  time: number;
  hold?: boolean;
}

const finite = (v: Vector3) => Number.isFinite(v.lengthSq());

/** Keeps a scripted shot in front of the crowd, wherever it was meant to stand. */
export function inside(s: Shot, size: Size = SIZE): Shot {
  const limit = size.fence - 1.3;
  for (const v of [s.from, s.to]) {
    const r = Math.hypot(v.x, v.z);
    if (r > limit) v.set((v.x * limit) / r, v.y + (r - limit) * 0.2, (v.z * limit) / r);
  }
  return s;
}

/** Third-person cam for the fight, scripted shots for the show, and one shake to rule them both. */
export class CameraMan {
  private trauma = 0;
  private shot: Shot | null = null;
  private shotTime = 0;
  private goal = new Vector3();
  private ahead = new Vector3();
  private pos = new Vector3(0, 6, 16);
  private look = new Vector3(0, 3, 0);
  private fov = 42;
  /** Degrees of temporary zoom, eased away. */
  private punch = 0;
  calm = false;
  /** Of the place the lens is in. */
  size: Size = SIZE;
  /** Moves the picture sideways or up (in half screens) so a card never covers the boss. */
  private off = { x: 0, y: 0 };

  constructor(readonly camera: PerspectiveCamera) {}

  slide(x: number, y: number, dt: number): void {
    this.off.x = MathUtils.damp(this.off.x, x, 4, dt);
    this.off.y = MathUtils.damp(this.off.y, y, 4, dt);
  }

  /** From the lens through the crosshair, without the shaking. */
  ray(out = new Ray()): Ray {
    out.origin.copy(this.pos);
    out.direction.subVectors(this.look, this.pos).normalize();
    return out;
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + (this.calm ? amount * 0.35 : amount));
  }

  kick(degrees: number): void {
    this.punch = Math.max(this.punch, degrees);
  }

  play(shot: Shot, cut = true): void {
    this.shot = shot;
    this.shotTime = 0;
    if (!cut) {
      shot.from = this.pos.clone();
      shot.look = this.look.clone();
      shot.fov = this.fov;
    }
  }

  release(): void {
    this.shot = null;
  }

  /** Portrait phones need a wider lens to fit a five-meter knight. */
  private lens(fov: number): number {
    const a = this.camera.aspect;
    if (a >= 1.5) return fov;
    const h = 2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) * 1.5) * 0.78;
    return Math.min(74, Math.max(fov, MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / Math.max(a, 0.42)))));
  }

  /** Where the lens points, in radians around the hero. Walking forward means walking this way. */
  yaw = Math.PI;
  private pitch = 0;
  /** Seconds since the player last moved the camera by hand. */
  private rested = 9;
  /** The player looks around by hand right now, even with the lens locked on. */
  get turned(): boolean {
    return this.rested < 0.9;
  }
  /** Locked on: the camera keeps the boss in view. Free: it only does what the player says. */
  locked = true;
  /** The mouse belongs to the game, so the player aims by hand. */
  held = false;

  /** Against a person the lens stays closer and lower than against a giant. */
  snug = false;
  /** Extra meters back, to keep a crowd of doubles in the picture. */
  wide = 0;
  private more = 0;
  /** How big the hero is, 1 as a rule. A giant gets a lens further away, a tiny one a world of giants. */
  bulk = 1;
  private grown = 0;
  /** The hero is suddenly somewhere else, so the lens must not travel there. */
  private jump = false;

  /** A hard cut behind the hero, for a teleport. */
  cut(yaw: number): void {
    this.face(yaw);
    this.jump = true;
  }

  /** 1 when the boss stands right in front of the hero. */
  private close = 0;

  /** Mouse or thumb, in radians. */
  turn(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = MathUtils.clamp(this.pitch + dy, this.snug ? -0.5 : -0.32, 0.62);
    this.rested = 0;
  }

  face(yaw: number): void {
    this.yaw = yaw;
    this.pitch = 0;
    this.rested = 9;
  }

  /** Behind the hero, over the shoulder. `urgency` is how tightly it holds on. */
  follow(hero: Vector3, boss: Vector3, tall: number, urgency: number, dt: number): void {
    if (!finite(hero) || !finite(boss) || ![tall, urgency, dt, this.wide, this.bulk].every(Number.isFinite)) return;
    const portrait = this.camera.aspect < 1;
    const gap = Math.hypot(boss.x - hero.x, boss.z - hero.z);
    this.rested += dt;
    if (this.locked && this.rested > 0.9) {
      const want = Math.atan2(boss.x - hero.x, boss.z - hero.z);
      const off = MathUtils.euclideanModulo(want - this.yaw + Math.PI, Math.PI * 2) - Math.PI;
      // Close to the boss a small step swings the angle a lot, so ease off there.
      this.yaw += off * (1 - Math.exp(-dt * MathUtils.clamp(gap * 0.75, 1.2, 5)));
      this.pitch = MathUtils.damp(this.pitch, 0, 2.5, dt);
    }
    // Near a giant the lens backs off, so both the hero's feet and the giant's head stay in the picture.
    this.close = MathUtils.damp(this.close, MathUtils.clamp(1 - (gap - 3) / 7, 0, 1), 3.5, dt);
    this.more = MathUtils.damp(this.more, this.wide, 5, dt);
    this.grown = MathUtils.damp(this.grown, this.bulk - 1, 6, dt);
    const back = this.more + this.grown * 3.6 + (this.snug ? (portrait ? 7.6 : 5) + this.close * 0.6 : (portrait ? 9 : 7.5) + this.close * 2);
    // Far enough over the shoulder that nobody hides behind their own back.
    const side = (portrait ? 0.25 : this.snug ? 2.35 : 1.3) + this.grown * (portrait ? 0.4 : 1.9);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const flat = Math.cos(this.pitch) * back;
    // A jump only nudges the lens. Somebody who flies takes it along, or they would leave the picture.
    const lift = Math.min(hero.y, 1.2) * 0.4 + Math.max(0, hero.y - 1.2) * 0.95;
    const goal = this.goal.set(hero.x - s * flat - c * side, Math.max(0.7, (this.snug ? (portrait ? 3.7 : 2.45) : portrait ? 4.2 : 3.15) + this.close * 0.45 + this.grown * 1.7 + lift + Math.sin(this.pitch) * back), hero.z - c * flat + s * side);
    // With the back to the fence the lens floats up over the heads of the crowd, so the hero never leaves the picture.
    const r = Math.hypot(goal.x, goal.z);
    const { fence: wall, lens: over } = this.size, fence = MathUtils.smoothstep(r, wall - 2.7, wall + 1.3);
    goal.y += fence * 1.5;
    if (r > over) {
      goal.x *= over / r;
      goal.z *= over / r;
      goal.y += (r - over) * 0.35;
    }
    // Look past the hero at the boss.
    const ahead = 5.5;
    const rise = this.close * tall * 0.09;
    const look = this.ahead.set(hero.x + s * ahead - c * side * 0.55, (this.snug ? 1.15 : portrait ? 1.7 : 1.95) - fence * 0.7 + rise + lift - Math.sin(this.pitch) * 5, hero.z + c * ahead + s * side * 0.55);
    const k = this.jump ? 1 : 1 - Math.exp(-dt * urgency * (this.rested < 0.3 ? 2.2 : 1));
    this.pos.lerp(goal, k);
    // Aiming by hand has to feel like the hand.
    this.look.lerp(look, this.locked || this.jump ? k : 1 - Math.exp(-dt * 40));
    this.jump = false;
    // Two people far apart: a longer lens, so the other one does not shrink to a dot.
    const lens = this.snug ? MathUtils.clamp(60 - gap * 1.35, 36, 54) : 57;
    this.fov += (lens - this.fov) * (1 - Math.exp(-dt * 4));
  }

  /** Aiming reads pos and look between pictures. */
  step(dt: number): void {
    if (this.shot) {
      const s = this.shot;
      if (!finite(s.from) || !finite(s.to) || !finite(s.look) || !finite(s.lookTo ?? s.look) || !Number.isFinite(s.fov) || !Number.isFinite(s.fovTo ?? s.fov) || !(s.time > 0)) return this.release();
      this.shotTime += dt;
      const k = Math.min(1, this.shotTime / s.time);
      const e = k * k * (3 - 2 * k);
      this.pos.lerpVectors(s.from, s.to, e);
      this.look.lerpVectors(s.look, s.lookTo ?? s.look, e);
      this.fov = MathUtils.lerp(s.fov, s.fovTo ?? s.fov, e);
      if (k >= 1 && !s.hold) this.shot = null;
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    this.punch *= Math.exp(-dt * 7);
  }

  update(t: number): void {
    if (!finite(this.pos) || !finite(this.look) || !Number.isFinite(t) || !Number.isFinite(this.fov)) return;
    const j = this.trauma * this.trauma;
    this.camera.position.copy(this.pos);
    this.camera.position.x += Math.sin(t * 61) * j * 0.5;
    this.camera.position.y += Math.sin(t * 73 + 2) * j * 0.5;
    this.camera.lookAt(this.look);
    this.camera.rotateZ(Math.sin(t * 53 + 1) * j * 0.05);
    const fov = this.lens(this.fov) - this.punch;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    const m = this.camera.projectionMatrix;
    m.elements[8]! -= this.off.x;
    m.elements[9]! -= this.off.y;
    this.camera.projectionMatrixInverse.copy(m).invert();
  }
}
