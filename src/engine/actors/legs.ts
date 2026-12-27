import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { restOf } from "../gfx/skin";
import type { Rig } from "./rig";

export interface LegSpec {
  /** Height of the ankle over the sole. */
  ankle: number;
  /** Ankle to the ball of the foot. */
  toe: number;
  /** Where the left foot stands at rest: to the side, ahead. The right one mirrors it and stands behind. */
  stand: [side: number, ahead: number];
  /** Degrees the toes point outward. */
  out: number;
  /** Meters per full cycle of two steps at a speed. */
  stride: (speed: number) => number;
  /** Speed at which it runs with both feet off the ground at times. */
  run: number;
  /** Height of a foot in the middle of a step: walking, running. */
  lift: [number, number];
  /** Seconds for a small step on the spot. */
  shuffle: number;
}

interface Foot {
  side: -1 | 1;
  names: [thigh: string, shin: string, foot: string, step: string];
  /** On the floor under the ankle, in the world. */
  at: Vector3;
  yaw: number;
  from: Vector3;
  fromYaw: number;
  /** 0 to 1 while in the air, -1 on the floor. */
  swing: number;
  /** 0 to 1 through the time on the floor. */
  held: number;
  shuffling: boolean;
  high: number;
  /** Heel up is positive. */
  pitch: number;
}

const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);
const near = (a: number) => MathUtils.euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI;
const ease = (k: number) => k * k * (3 - 2 * k);
const hipAt = new Vector3(), goal = new Vector3(), dir = new Vector3(), pole = new Vector3(), knee = new Vector3(), ax = new Vector3(), ay = new Vector3(), az = new Vector3();
const inv = new Matrix4(), basis = new Matrix4(), qThigh = new Quaternion(), qShin = new Quaternion(), qFoot = new Quaternion(), qRoot = new Quaternion(), q = new Quaternion();

/**
 * Feet that stand on the ground. A foot is put down in the world and stays there until its next step, however the body
 * moves above it. The cycle is driven by the distance covered, never by the clock, so nothing slides. The legs are then
 * bent to reach the feet.
 */
export class Legs {
  /** 0 to 1 through a cycle. The left foot lands at 0, the right one at 0.5. */
  phase = 0;
  readonly vel = new Vector3();
  speed = 0;
  /** 0 standing, 1 moving. */
  moving = 0;
  /** 0 walking, 1 running. */
  running = 0;
  /** Share of the cycle a foot is on the floor. */
  duty = 0.6;
  /** 1 when the legs follow the feet, 0 when a clip moves them. */
  hold = 1;
  /** Height of the ground, for somebody on top of a block. */
  floor = 0;
  onStep: ((at: Vector3, running: number) => void) | null = null;
  private last = new Vector3(NaN);
  private feet: Foot[];
  private thigh: number;
  private shin: number;
  private socket: Vector3[];

  constructor(private rig: Rig, private spec: LegSpec) {
    const foot = (side: -1 | 1, s: "L" | "R"): Foot => ({ side, names: [`leg${s}`, `shin${s}`, `foot${s}`, `step${s}`], at: new Vector3(), yaw: 0, from: new Vector3(), fromYaw: 0, swing: -1, held: 0, shuffling: false, high: 0, pitch: 0 });
    this.feet = [foot(-1, "L"), foot(1, "R")];
    const hip = rig.restAt("legL").y, kneeAt = hip + rig.restAt("shinL").y;
    this.thigh = hip - kneeAt;
    this.shin = kneeAt - spec.ankle;
    const hips = restOf(rig, "hips");
    this.socket = this.feet.map((f) => rig.restAt(f.names[0]).clone().sub(hips));
  }

  private rest(f: Foot, scale: number, yaw: number, at: Vector3, out: Vector3): Vector3 {
    const [side, ahead] = this.spec.stand;
    const still = 1 - this.moving;
    const x = f.side * side * (1 - 0.45 * this.moving) * scale, z = -f.side * ahead * still * scale;
    return out.set(at.x + Math.cos(yaw) * x + Math.sin(yaw) * z, 0, at.z - Math.sin(yaw) * x + Math.cos(yaw) * z);
  }

  /** Puts both feet under the body at once. */
  plant(): void {
    const { root } = this.rig;
    for (const f of this.feet) {
      this.rest(f, root.scale.z, root.rotation.y, root.position, f.at);
      f.yaw = root.rotation.y - f.side * -1 * MathUtils.degToRad(this.spec.out);
      f.swing = -1;
      f.shuffling = false;
      f.high = f.pitch = 0;
    }
  }

  /** Moves the feet. Call it before the body is posed, so the body can move with the steps. */
  walk(dt: number, free: boolean): void {
    const { root } = this.rig, { spec } = this;
    const scale = root.scale.z, yaw = root.rotation.y, at = root.position;
    const jumped = Number.isNaN(this.last.x) || Math.hypot(at.x - this.last.x, at.z - this.last.z) > 2.5;
    if (jumped) {
      this.vel.set(0, 0, 0);
      this.last.copy(at);
      this.plant();
    }
    if (dt <= 0) return;
    goal.set((at.x - this.last.x) / dt, 0, (at.z - this.last.z) / dt);
    this.vel.lerp(goal, 1 - Math.exp(-dt * 24));
    this.last.copy(at);
    this.speed = this.vel.length();
    const v = this.speed / scale;
    const air = at.y > this.floor + 0.03;
    this.moving = MathUtils.damp(this.moving, v > 0.5 ? 1 : 0, 12, dt);
    this.running = MathUtils.damp(this.running, MathUtils.smoothstep(v, spec.run * 0.55, spec.run), 10, dt);
    this.duty = MathUtils.lerp(0.62, 0.37, this.running);
    this.hold = MathUtils.damp(this.hold, free || air ? 0 : 1, air ? 22 : 16, dt);
    const long = spec.stride(v) * scale, cycle = long / Math.max(this.speed, 0.01);
    const wasOff = this.hold < 0.3;
    if (air || (free && wasOff)) {
      this.plant();
      return;
    }
    const stepping = v > 0.5;
    if (stepping) this.phase = (this.phase + (this.speed / long) * dt) % 1;
    const { duty } = this;
    this.feet.forEach((f, i) => {
      const p = (this.phase + i * 0.5) % 1;
      const wantYaw = yaw + f.side * MathUtils.degToRad(spec.out) * (1 - 0.7 * this.moving);
      this.rest(f, scale, yaw, at, goal);
      if (stepping) {
        f.shuffling = false;
        if (p < duty) {
          if (f.swing >= 0) this.land(f, goal.addScaledVector(this.vel, (duty * cycle) / 2 - p * cycle), wantYaw);
          f.held = p / duty;
        } else {
          const k = (p - duty) / (1 - duty);
          if (f.swing < 0) this.lift(f);
          f.swing = k;
          goal.addScaledVector(this.vel, (1 - k) * (1 - duty) * cycle + (duty * cycle) / 2);
          f.at.lerpVectors(f.from, goal, ease(k));
          f.yaw = f.fromYaw + near(wantYaw - f.fromYaw) * ease(k);
          f.high = Math.sin(Math.PI * Math.pow(k, 0.8)) * MathUtils.lerp(spec.lift[0], spec.lift[1], this.running) * scale;
          f.pitch = MathUtils.lerp(0.75 + 0.35 * this.running, -0.32, MathUtils.smoothstep(k, 0.05, 0.85));
        }
        return;
      }
      // Standing: a foot that ended up in the wrong place takes one small step, one foot at a time.
      const other = this.feet[1 - i]!;
      if (f.swing < 0) {
        f.held = MathUtils.damp(f.held, 0.3, 8, dt);
        const off = Math.hypot(f.at.x - goal.x, f.at.z - goal.z) / scale, turned = Math.abs(near(f.yaw - wantYaw));
        const worse = Math.hypot(other.at.x - this.rest(other, scale, yaw, at, dir).x, other.at.z - dir.z) / scale;
        if (other.swing < 0 && off + 0.001 >= worse && (off > this.thigh * 0.24 || turned > 0.5)) {
          this.lift(f);
          f.shuffling = true;
        }
      } else {
        f.swing = Math.min(1, f.swing + dt / spec.shuffle);
        const k = f.swing;
        f.at.lerpVectors(f.from, goal, ease(k));
        f.yaw = f.fromYaw + near(wantYaw - f.fromYaw) * ease(k);
        f.high = Math.sin(Math.PI * k) * spec.lift[0] * 0.8 * scale;
        f.pitch = MathUtils.lerp(0.45, 0, k);
        if (k >= 1) this.land(f, goal, wantYaw);
      }
    });
  }

  private lift(f: Foot): void {
    f.from.copy(f.at);
    f.fromYaw = f.yaw;
    f.swing = 0;
  }

  private land(f: Foot, at: Vector3, yaw: number): void {
    f.at.copy(at).setY(0);
    f.yaw = yaw;
    f.swing = -1;
    f.high = 0;
    f.held = 0;
    if (this.hold > 0.6) this.onStep?.(f.at, this.running);
  }

  /** Bends the legs so the feet are where they stand. Call it after the body is posed. */
  solve(): void {
    const { root } = this.rig, { spec } = this;
    const scale = root.scale.z, hips = this.rig.get("hips");
    hips.updateMatrix();
    root.updateMatrixWorld();
    inv.copy(root.matrixWorld).invert();
    root.getWorldQuaternion(qRoot).invert();
    this.feet.forEach((f, i) => {
      const [thighName, shinName, footName, stepName] = f.names;
      const thigh = this.rig.get(thighName), shin = this.rig.get(shinName), foot = this.rig.get(footName);
      if (this.hold < 0.01) return;
      hipAt.copy(this.socket[i]!).applyMatrix4(hips.matrix);
      const step = this.rig.get(stepName).position;
      const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
      const planted = f.swing < 0;
      // Weight rolls from the heel to the ball of the foot.
      let pitch = f.pitch;
      if (planted) pitch = MathUtils.lerp(f.pitch, 0, Math.min(1, f.held * 8)) + MathUtils.smoothstep(f.held, 0.5, 1) * 0.75 * this.moving;
      if (planted && f.held > 0.13) f.pitch = 0;
      const place = (bend: number) => {
        // Around the ball of the foot while it stands on it.
        const roll = planted && bend > 0 ? spec.toe * (1 - Math.cos(bend)) + spec.ankle * Math.sin(bend) : 0;
        const up = planted && bend > 0 ? spec.toe * Math.sin(bend) + spec.ankle * Math.cos(bend) : spec.ankle;
        goal.set(f.at.x + s * roll * scale, this.floor + f.high + up * scale, f.at.z + c * roll * scale).applyMatrix4(inv).add(step);
        return goal.distanceTo(hipAt);
      };
      const reach = (this.thigh + this.shin) * 0.997;
      let far = place(pitch);
      if (planted) for (let n = 0; n < 8 && far > reach && pitch < 1.2; n++) far = place((pitch += 0.15));
      dir.copy(goal).sub(hipAt);
      far = Math.max(dir.length(), Math.abs(this.thigh - this.shin) + 0.02);
      dir.normalize();
      const d = Math.min(far, reach);
      // Knees point where the body and the foot point.
      pole.set(s, 0, c).applyQuaternion(qRoot).add(az.set(f.side * 0.12, 0, 1)).normalize();
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const cos = MathUtils.clamp((this.thigh ** 2 + d * d - this.shin ** 2) / (2 * this.thigh * d), -1, 1);
      knee.copy(hipAt).addScaledVector(dir, this.thigh * cos).addScaledVector(pole, this.thigh * Math.sqrt(1 - cos * cos));
      goal.copy(hipAt).addScaledVector(dir, d);
      ax.copy(pole).cross(dir).normalize();
      this.along(hipAt, knee, qThigh);
      this.along(knee, goal, qShin);
      qFoot.copy(qRoot).multiply(q.setFromAxisAngle(Y, f.yaw)).multiply(q.setFromAxisAngle(X, pitch));
      const k = this.hold;
      thigh.position.lerp(hipAt, k);
      thigh.quaternion.slerp(qThigh, k);
      shin.quaternion.slerp(q.copy(qThigh).invert().multiply(qShin), k);
      foot.quaternion.slerp(q.copy(qShin).invert().multiply(qFoot), k);
    });
  }

  /** The turn that points a hanging bone from `a` to `b`, with the knee's hinge kept level. */
  private along(a: Vector3, b: Vector3, out: Quaternion): void {
    ay.copy(a).sub(b).normalize();
    az.copy(ax).cross(ay).normalize();
    out.setFromRotationMatrix(basis.makeBasis(ax, ay, az));
  }
}
