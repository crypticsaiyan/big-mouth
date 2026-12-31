import { MathUtils, Vector3 } from "three";
import { SIZE } from "../world/size";
import { heroClips, type Hero } from "./hero";

/** Meters from the center where the rubble starts. Nobody walks past it. */
export const EDGE = SIZE.edge;
const RUN = 6.6;
const ROLL = { speed: 12.5, time: 0.44, safe: 0.32, cost: 0.24, sharp: 0.16 };
/** Meters of one teleport. */
const WARP = 5;
/** Height of somebody who flies: at rest and with Space held down. */
const HOVER = { low: 1.15, high: 3.3 };

/** The hero's feet: running in any direction, jumping, rolling and being knocked about. */
export class Runner {
  /** Where the hero stands. `y` is the height of a jump. */
  readonly at = new Vector3(0, 0, 8.5);
  readonly vel = new Vector3();
  /** Which way the body points, in radians. */
  heading = Math.PI;
  /** What the player asks for, -1 to 1: `x` right, `y` forward, seen from the camera. */
  readonly want = { x: 0, y: 0, up: false };
  /** Boosts change what these feet can do. */
  flying = false;
  spring = 1;
  /** Something holds on to these feet: no jumping, no rolling. */
  rooted = false;
  /** Rolls become teleports. */
  warps = false;
  private lift = 0;
  /** Height of what is under these feet: 0, or the top of a low block. */
  floor = 0;
  /** Where the floor ends for these feet. */
  edge = EDGE;
  /** Seconds left of a roll. */
  rolling = 0;
  /** On the way down from the air, straight at something. */
  private plunge: { from: Vector3; to: Vector3; t: number; time: number } | null = null;
  private readonly rollWay = new Vector3();
  private push = new Vector3();
  stun = 0;

  constructor(private hero: Hero) {}

  /** Same feet, new clothes. */
  become(hero: Hero): void {
    this.hero = hero;
  }

  reset(x: number, z: number, heading: number): void {
    this.at.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.push.set(0, 0, 0);
    this.heading = heading;
    this.lift = this.rolling = this.stun = this.floor = 0;
    this.plunge = null;
  }

  get airborne() {
    return this.at.y > this.floor;
  }
  /** Attacks pass through during the first part of a roll. */
  get untouchable() {
    return this.rolling > ROLL.time - ROLL.safe;
  }
  /** So late that it was almost a hit: the mark of somebody who can read an attack. */
  get sharp() {
    return this.rolling > ROLL.time - ROLL.sharp;
  }
  get busy() {
    return this.rolling > 0 || this.plunge !== null;
  }
  get diving() {
    return this.plunge !== null;
  }

  dive(to: Vector3, time: number): void {
    this.plunge = { from: this.at.clone(), to: to.clone().setY(0.02), t: 0, time };
    this.rolling = 0;
  }
  /** A step into the blow. */
  lunge(x: number, z: number): void {
    this.push.set(x, 0, z);
  }

  jump(): boolean {
    if (this.rooted || this.airborne || this.stun > 0 || this.rolling > 0) return false;
    this.lift = 9.6 * this.spring;
    this.at.y = this.floor + 0.01;
    return true;
  }

  /** Rolls where the player steers, or straight back when standing still. Returns the breath it costs, 0 if it did not happen. */
  roll(yaw: number, breath: number): number {
    if (this.rooted || (this.airborne && !this.flying) || this.stun > 0 || this.rolling > 0 || breath < ROLL.cost * 0.6) return 0;
    this.steer(yaw, this.rollWay);
    if (this.rollWay.lengthSq() < 0.05) this.rollWay.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.rollWay.normalize();
    this.heading = Math.atan2(this.rollWay.x, this.rollWay.z);
    if (this.warps) this.warp(this.at.clone().addScaledVector(this.rollWay, WARP), this.heading);
    else {
      this.rolling = ROLL.time;
      this.hero.rig.play(heroClips.roll);
    }
    return ROLL.cost;
  }

  /** Gone here, there at once. Nothing can touch these feet for as long as at the start of a roll. */
  warp(to: Vector3, heading: number): void {
    const y = this.at.y, r = Math.hypot(to.x, to.z);
    this.at.copy(to).multiplyScalar(r > this.edge ? this.edge / r : 1).setY(y);
    this.vel.set(0, 0, 0);
    this.push.set(0, 0, 0);
    this.plunge = null;
    this.stun = 0;
    this.heading = heading;
    this.rollWay.set(0, 0, 0);
    this.rolling = ROLL.time;
  }

  /** Somebody else's feet: they decide where they are, this only shows it. */
  ghost(p: { x: number; y: number; z: number; vx: number; vz: number; heading: number; rolling: number }, _dt: number): void {
    if (p.rolling > 0 && this.rolling <= 0 && !this.warps) this.hero.rig.play(heroClips.roll);
    this.at.set(p.x, p.y, p.z);
    this.vel.set(p.vx, 0, p.vz);
    this.heading = p.heading;
    this.rolling = p.rolling;
  }

  knock(from: Vector3, force: number): void {
    this.plunge = null;
    this.push.set(this.at.x - from.x, 0, this.at.z - from.z).setY(0).normalize().multiplyScalar(force);
    this.rolling = 0;
  }

  /** Off the ground, whether these feet like it or not. */
  launch(up: number): void {
    this.lift = Math.max(this.lift, up);
    this.at.y = Math.max(this.at.y, this.floor + 0.01);
    this.rolling = 0;
  }

  private steer(yaw: number, out: Vector3): Vector3 {
    const { x, y } = this.want;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    out.set(s * y - c * x, 0, c * y + s * x);
    return out.lengthSq() > 1 ? out.normalize() : out;
  }

  /** `yaw` is where the camera looks, `aim` where the boss is, `face` turns the body to the boss even while running. Returns true on the frame the hero lands. */
  update(dt: number, yaw: number, aim: number, active: boolean, slow: number, face = false): boolean {
    this.stun = Math.max(0, this.stun - dt);
    this.rolling = Math.max(0, this.rolling - dt);
    if (this.plunge) {
      const p = this.plunge, k = Math.min(1, (p.t += dt) / p.time), was = this.at.clone();
      // A short breath at the top, then faster and faster.
      this.at.lerpVectors(p.from, p.to, k * k);
      this.at.y += Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.5;
      if (dt > 0) this.vel.subVectors(this.at, was).divideScalar(dt).setY(0).clampLength(0, 9);
      this.heading = Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z);
      this.hero.lean = 0;
      if (k < 1) return false;
      this.plunge = null;
      this.vel.set(0, 0, 0);
      this.stun = Math.max(this.stun, 0.22);
      return true;
    }
    const way = new Vector3();
    if (this.rolling > 0) this.vel.copy(this.rollWay).multiplyScalar(ROLL.speed * (0.45 + 0.55 * (this.rolling / ROLL.time)));
    else {
      if (active && this.stun <= 0) this.steer(yaw, way);
      const k = 1 - Math.exp(-dt * (this.airborne && !this.flying ? 3 : 11));
      this.vel.lerp(way.multiplyScalar(RUN * slow), k);
    }
    this.push.multiplyScalar(Math.exp(-dt * 5));
    this.at.x += (this.vel.x + this.push.x) * dt;
    this.at.z += (this.vel.z + this.push.z) * dt;
    const r = Math.hypot(this.at.x, this.at.z);
    if (r > this.edge) {
      this.at.x *= this.edge / r;
      this.at.z *= this.edge / r;
    }
    let landed = false;
    if (this.flying) {
      this.at.y = Math.max(0.02, MathUtils.damp(this.at.y, (this.stun > 0 ? 0.02 : active && this.want.up ? HOVER.high : HOVER.low) + Math.sin(performance.now() / 420) * 0.09, this.want.up ? 3 : 2.2, dt));
      this.lift = 0;
    } else if (this.airborne || this.lift > 0) {
      this.at.y += this.lift * dt;
      this.lift -= 27 * dt;
      if (this.at.y <= this.floor) {
        this.at.y = this.floor;
        this.lift = 0;
        landed = true;
      }
    }
    // Runs where it is going, turns to the boss when it stops.
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const goal = this.rolling > 0 ? this.heading : speed > 1.2 && !face ? Math.atan2(this.vel.x, this.vel.z) : aim;
    const off = MathUtils.euclideanModulo(goal - this.heading + Math.PI, Math.PI * 2) - Math.PI;
    this.heading += off * (1 - Math.exp(-dt * 12));
    this.hero.lean = MathUtils.damp(this.hero.lean, MathUtils.clamp(-off * 0.8, -1, 1) * Math.min(1, speed / 3), 8, dt);
    return landed;
  }

  /** Puts the body where the feet are, tumbling around its middle during a roll or when `turn` says so. */
  pose(offset: Vector3, turn = 0): void {
    const { root } = this.hero;
    this.hero.legs.floor = this.floor;
    root.position.copy(this.at).add(offset);
    root.rotation.y = this.heading;
    if (turn) return this.tumble(turn, 0.9);
    if (this.rolling <= 0 || this.warps) return;
    const k = 1 - this.rolling / ROLL.time;
    this.tumble(k * Math.PI * 2, 0.62);
    // Curled up it is lower than it stands.
    root.position.y -= 0.15 * Math.sin(Math.PI * k);
  }

  /** Head over heels around a point `h` above the feet. */
  private tumble(spin: number, h: number): void {
    const { root } = this.hero;
    root.rotation.x = spin;
    root.position.y += h - h * Math.cos(spin);
    const back = -h * Math.sin(spin);
    root.position.x += Math.sin(this.heading) * back;
    root.position.z += Math.cos(this.heading) * back;
  }
}
