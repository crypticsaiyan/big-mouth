import type { HeroPose } from "../actors/hero";
import { Group, MathUtils, Mesh, Quaternion, Vector3, type Material, type Object3D, type PerspectiveCamera, type Vector2 } from "three";
import type { Attack, Recipe } from "../../../shared/recipe";
import { ELEMENT_COLOR, P } from "../gfx/palette";
import { matter } from "../gfx/matter";
import { matrixOf, Sculpt } from "../gfx/sculpt";
import type { Sound } from "../audio/sound";
import type { CameraMan, Shot } from "../camera";
import type { Cinema } from "../gfx/cinema";
import type { Particles } from "../fx/particles";
import type { BuiltWeapon } from "./builder";
import { shaft } from "../fx/shaft";
import { addPart, FINISH } from "./parts";
import { empower } from "./empower";
import { performMove } from "./moves";
import { clearProps } from "./moves/stage";
import { playScene } from "./scene";

/** Everything a weapon may touch while it does its thing. */
export interface ActWorld {
  root: Group;
  particles: Particles;
  sound: Sound;
  cam: CameraMan;
  /** Where the held weapon floats. */
  hold(out: Vector3): Vector3;
  heroBase(out: Vector3): Vector3;
  /** Moves the hero away from their spot, for leaping attacks. */
  heroOffset: Vector3;
  heroPose(pose: HeroPose): void;
  /** A joint of the hero, to start things from a hand or the mouth. */
  joint(name: string): Object3D;
  bossAim(out: Vector3): Vector3;
  /** Where the boss stands, on the floor. */
  foot(out: Vector3): Vector3;
  /** Unit vector from boss to hero, flat. */
  facing(out: Vector3): Vector3;
  /** `share` of the weapon's damage lands now. */
  strike(share: number, at: Vector3, last: boolean): void;
  guard(): void;
  /** How big the target is: 1 for a boss, less for a person. */
  big: number;
  /** Bigger for the final word. */
  boost: number;
  /** Hides the arena for this frame, for powers that open another world. */
  veil(): void;
  /** The world this attack opens stays when the scene is over, so it does not break like glass. */
  stays?: boolean;
  camera: PerspectiveCamera;
  /** Freezes the boss for some seconds. */
  pin(seconds: number): void;
  /** The picture itself: cuts, impact frames, stopped time, breaking glass. */
  cinema: Cinema;
  /** Black and white impact frame for some seconds. `flip` starts with the negative. */
  impact(seconds: number, flip?: boolean): void;
  /** One white frame that dies quickly. */
  flash(amount: number): void;
  /** Speed lines around the picture. Call it on every frame that should have them. */
  rays(amount: number): void;
  /** Keeps the picture of this frame, so it can break. */
  keepFrame(): void;
  /** Where a point is in the picture, in screen heights from the middle. */
  stageAt(at: Vector3, out: Vector2): void;
  /** Big lettering: the hero shouts a name, or a new place is introduced. */
  title(kind: "call" | "place", big: string, small: string, tone: string): void;
  /** Camera shot in world coordinates, kept inside the barriers. */
  shoot(shot: Shot): void;
  /** Gives the camera back to the player. */
  release(): void;
  /** 0 to 1, flattens the boss. */
  squash(amount: number): void;
  /** Holds the target away from its place and turned over, for this frame. A boss is too heavy for it. */
  toss?(by: Vector3, turn: number): void;
  /** A one-color copy of the hero. */
  double(skin: Material): Group;
  /** Closes whatever world a power opened. */
  clear(): void;
}

/** Returns true when finished. */
type Step = (dt: number) => boolean;

const Y = new Vector3(0, 1, 0);
const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const q = new Quaternion();

/** Yaw that points a weapon's +Z at the boss. */
const yawTo = (from: Vector3, to: Vector3) => Math.atan2(to.x - from.x, to.z - from.z);

const debris = (w: ActWorld, weapon: BuiltWeapon, vel: Vector3): Step => {
  // Bounce off, lie there for a moment, then shrink away.
  let t = 0;
  const spin = new Vector3(Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4);
  const size = weapon.root.scale.x;
  return (dt) => {
    t += dt;
    vel.y -= 26 * dt;
    weapon.root.position.addScaledVector(vel, dt);
    if (weapon.root.position.y < size * 0.3) {
      weapon.root.position.y = size * 0.3;
      if (vel.y < -4) w.sound.land();
      vel.y *= -0.38;
      vel.x *= 0.6;
      vel.z *= 0.6;
      spin.multiplyScalar(0.45);
    }
    weapon.root.rotation.x += spin.x * dt;
    weapon.root.rotation.y += spin.y * dt;
    weapon.root.rotation.z += spin.z * dt;
    if (t > 0.9) weapon.root.scale.setScalar(size * Math.max(0.001, 1 - (t - 0.9) / 0.3));
    return t > 1.2;
  };
};

const bounceOff = (w: ActWorld) => {
  w.facing(c);
  return new Vector3(c.x * 5 + (Math.random() - 0.5) * 6, 7.5, c.z * 5 + (Math.random() - 0.5) * 3);
};

const heldSize = (r: Recipe) => 1.0 + r.size * 0.34;

const ACTS: Record<Attack, (w: ActWorld, weapon: BuiltWeapon, recipe: Recipe) => Step> = {
  swing(w, weapon, r) {
    let t = 0;
    let hit = false;
    const size = (heldSize(r) + 0.7) * w.boost;
    const grip = new Vector3();
    // Leaps the whole way to the boss, then hops back.
    const gap = w.heroBase(new Vector3()).setY(0).distanceTo(w.foot(new Vector3()));
    const reach = Math.max(0.6, gap - 0.9 - 1.8 * w.big);
    let back = reach;
    w.heroPose("swing");
    w.sound.whoosh(1.2);
    const pivot = new Group();
    w.root.add(pivot);
    pivot.add(weapon.root);
    weapon.root.position.set(0, size * 0.42, 0);
    weapon.root.rotation.set(0, 0, 0);
    weapon.root.scale.setScalar(size);
    let after: Step | null = null;
    return (dt) => {
      if (after) {
        const done = after(dt);
        back = Math.max(0, back - dt * (9 + reach * 1.7));
        w.heroOffset.setY(0).setLength(back || 0.0001);
        if (back === 0) w.heroOffset.set(0, 0, 0);
        w.heroOffset.y = Math.max(0, Math.sin(Math.min(1, back / reach) * Math.PI) * 1.4);
        return done && back === 0;
      }
      t += dt;
      const k = Math.min(1, t / 0.4);
      w.facing(a);
      const leap = 1 - Math.pow(1 - k, 2);
      // The rig still has the last frame's leap. Carry the grip forward with this step.
      w.joint("handR").getWorldPosition(grip).lerp(w.joint("handL").getWorldPosition(c), 0.5).sub(w.heroOffset);
      w.heroOffset.copy(a).multiplyScalar(-reach * leap);
      w.heroOffset.y = Math.sin(k * Math.PI) * (0.48 + 0.7 * w.big);
      pivot.position.copy(grip).add(w.heroOffset);
      pivot.rotation.set(0, Math.atan2(-a.x, -a.z), 0);
      const aim = w.bossAim(b).addScaledVector(a, 1.2 * w.big).sub(pivot.position);
      const down = Math.atan2(Math.hypot(aim.x, aim.z), aim.y);
      const swing = k < 0.45 ? MathUtils.lerp(-0.2, -1.9, k / 0.45) : MathUtils.lerp(-1.9, down, Math.pow((k - 0.45) / 0.55, 1.7));
      pivot.rotateX(swing);
      if (k >= 1 && !hit) {
        hit = true;
        w.bossAim(b).addScaledVector(a, 1.2 * w.big);
        w.strike(1, b, true);
        weapon.root.getWorldPosition(c);
        weapon.root.getWorldQuaternion(q);
        w.root.add(weapon.root);
        weapon.root.position.copy(c);
        weapon.root.quaternion.copy(q);
        pivot.removeFromParent();
        w.heroPose("none");
        after = debris(w, weapon, bounceOff(w));
      }
      return false;
    };
  },

  throw(w, weapon, r) {
    let t = 0;
    const from = w.hold(new Vector3());
    const to = new Vector3();
    const time = 0.42 + r.wt * 0.035;
    const size = heldSize(r) * w.boost;
    w.heroPose("throw");
    w.sound.whoosh();
    let after: Step | null = null;
    const spinY = yawTo(from, w.bossAim(b));
    return (dt) => {
      if (after) return after(dt);
      t += dt;
      const k = Math.min(1, t / time);
      w.bossAim(to).addScaledVector(w.facing(a), 1.1 * w.big);
      weapon.root.position.lerpVectors(from, to, k);
      weapon.root.position.y += Math.sin(k * Math.PI) * (1.2 + r.wt * 0.35);
      weapon.root.rotation.set(k * 11, spinY, k * 2);
      weapon.root.scale.setScalar(size * (1 + Math.sin(k * Math.PI) * 0.25));
      if (Math.random() < 0.5) w.particles.element(r.el, weapon.root.position, 1, 0.45);
      if (k >= 1) {
        w.strike(1, to, true);
        after = debris(w, weapon, bounceOff(w));
      }
      return false;
    };
  },

  shoot(w, weapon, r) {
    let t = 0;
    let fired = 0;
    const shots = Math.max(4, r.n);
    const gap = Math.min(0.13, 1.05 / shots);
    const size = (heldSize(r) + 0.2) * w.boost;
    const ammoSculpt = new Sculpt();
    const tint = r.el === "none" ? (r.parts[1]?.color ?? P.bulb) : ELEMENT_COLOR[r.el]!;
    addPart(ammoSculpt, r.ammo, tint, { ...FINISH.plastic, glow: r.ammo === "ball" ? 0.4 : 0.08 }, matrixOf());
    const ink = matter();
    const geo = ammoSculpt.build(ink);
    const live: { node: Group; from: Vector3; to: Vector3; k: number; wob: number }[] = [];
    let landed = 0;
    w.heroPose("brace");
    return (dt) => {
      t += dt;
      w.hold(a);
      w.bossAim(b);
      const kick = Math.max(0, 1 - ((t % gap) / gap) * 1.6);
      weapon.root.position.copy(a);
      weapon.root.rotation.set(-0.1 - kick * 0.22, yawTo(a, b), 0);
      weapon.root.position.addScaledVector(w.facing(c), kick * 0.3);
      weapon.root.scale.setScalar(size * (landed >= shots ? Math.max(0.001, 1 - (t - shots * gap - 0.35) / 0.3) : 1 + kick * 0.06));
      while (fired < shots && t >= fired * gap) {
        fired++;
        const node = geo.clone();
        node.scale.setScalar((0.5 + r.size * 0.09) * (r.ammo === "ball" ? 0.75 : 1.25) * w.boost);
        w.root.add(node);
        const from = a.clone().addScaledVector(w.facing(c), -size * 0.55);
        const to = b.clone().add(new Vector3((Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 2, 0).multiplyScalar(w.big)).addScaledVector(c, 1.1 * w.big);
        live.push({ node, from, to, k: 0, wob: Math.random() * 6 });
        w.sound.pew();
        w.particles.burst({ at: from, bit: "puff", count: 2, color: P.tooth, size: 0.35, speed: 2, gravity: 0, grow: 1.4, life: 0.25 });
        w.cam.shake(0.1);
      }
      for (const s of live) {
        if (s.k >= 1) continue;
        s.k = Math.min(1, s.k + dt / 0.26);
        s.node.position.lerpVectors(s.from, s.to, s.k);
        s.node.position.y += Math.sin(s.k * Math.PI) * 0.5 + Math.sin(s.k * 14 + s.wob) * 0.12;
        s.node.lookAt(s.to);
        if (s.k >= 1) {
          s.node.removeFromParent();
          landed++;
          w.strike(1 / shots, s.to, landed === shots);
        }
      }
      if (landed < shots || t <= shots * gap + 0.65) return false;
      // Every projectile borrowed the same geometry and material.
      geo.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
      ink.dispose();
      return true;
    };
  },

  drop(w, weapon, r) {
    let t = 0;
    let after: Step | null = null;
    const size = (2.1 + r.size * 0.5) * w.boost, high = 4.7 + 2.6 * w.big + size * 0.35;
    const from = w.hold(new Vector3());
    const aim = w.bossAim(new Vector3());
    const top = new Vector3();
    w.heroPose("throw");
    w.sound.whoosh(0.8);
    return (dt) => {
      if (after) return after(dt);
      t += dt;
      if (t < 0.32) {
        // Up and out of frame first.
        const k = t / 0.32;
        weapon.root.position.lerpVectors(from, b.lerpVectors(from, aim, k).setY(high), 1 - (1 - k) ** 2);
        weapon.root.scale.setScalar(MathUtils.lerp(heldSize(r), size, k));
        return false;
      }
      const k = Math.min(1, (t - 0.32) / 0.42);
      w.bossAim(aim);
      top.set(aim.x, aim.y + 2.6 * w.big, aim.z);
      weapon.root.position.set(aim.x, MathUtils.lerp(high, top.y + size * 0.22, k * k), aim.z);
      weapon.root.rotation.set(0.12, yawTo(aim, from) + 0.3, Math.sin(k * 5) * 0.12);
      weapon.root.scale.setScalar(size);
      if (k >= 1) {
        w.strike(1, top, true);
        w.particles.ring(w.foot(b).setY(0.06), 7.5, P.tooth, 0.55);
        w.particles.burst({ at: w.foot(b).setY(0.3), bit: "puff", count: 16, color: [P.tooth, P.floorDark], speed: 11, size: 0.9, gravity: 0, drag: 3.4, grow: 1.5, life: 0.7 });
        w.facing(c);
        // Bounce sideways, away from the thrower's camera.
        after = debris(w, weapon, new Vector3(c.z * 5 - c.x * 2, 4, -c.x * 5 - c.z * 2));
      }
      return false;
    };
  },

  beam(w, weapon, r) {
    let t = 0;
    let ticks = 0;
    const size = (heldSize(r) + 0.2) * w.boost;
    const tint = ELEMENT_COLOR[r.el]!;
    const beam = shaft(tint);
    w.root.add(beam);
    w.heroPose("brace");
    w.sound.beam(r.el);
    const TIME = 1.05;
    return (dt) => {
      t += dt;
      const from = w.hold(a);
      const to = w.bossAim(b);
      weapon.root.position.copy(from);
      weapon.root.rotation.set(-0.05 + Math.sin(t * 60) * 0.03, yawTo(from, to), 0);
      weapon.root.scale.setScalar(size * (t > TIME ? Math.max(0.001, 1 - (t - TIME) / 0.25) : 1));
      const width = (0.26 + r.size * 0.07) * w.boost;
      const muzzle = c.copy(to).sub(from).normalize().multiplyScalar(size * 0.42).add(from);
      beam.position.copy(muzzle);
      beam.lookAt(to);
      beam.scale.set(width, width, muzzle.distanceTo(to));
      beam.material.uniforms.uK!.value = Math.min(1, t * 9) * MathUtils.clamp((TIME - t) / 0.12, 0, 1);
      beam.material.uniforms.uT!.value = t;
      beam.material.uniforms.uLong!.value = muzzle.distanceTo(to);
      beam.visible = t < TIME;
      if (t < TIME) {
        w.particles.element(r.el, to, 1, 0.8);
        w.cam.shake(0.05);
        if (r.el === "sound" && Math.random() < 0.3) w.particles.ring(to, 3, tint, 0.3, beam.quaternion);
      }
      while (ticks < 6 && t > 0.12 + ticks * 0.15) {
        ticks++;
        w.strike(1 / 6, to.clone(), ticks === 6);
      }
      if (t > TIME + 0.25) {
        beam.removeFromParent();
        beam.material.dispose();
        return true;
      }
      return false;
    };
  },

  swarm(w, weapon, r) {
    let t = 0;
    const count = Math.max(5, Math.min(12, r.n));
    const from = w.hold(new Vector3());
    const members = Array.from({ length: count }, (_, i) => {
      const node = i === 0 ? weapon.root : weapon.root.clone();
      if (i) w.root.add(node);
      return { node, delay: i * 0.055, seed: Math.random() * 10, hits: 0, k: 0 };
    });
    const size = (0.75 + r.size * 0.16) * w.boost;
    let landed = 0;
    w.heroPose("throw");
    w.sound.whoosh(0.7);
    return (dt) => {
      t += dt;
      w.bossAim(b);
      for (const m of members) {
        const k = Math.min(1, Math.max(0, (t - m.delay) / 0.62));
        const ang = t * 9 + m.seed * 4;
        const orbit = Math.sin(k * Math.PI) * 2.2 + (k >= 1 ? 0.7 + w.big : 0);
        m.node.position.lerpVectors(from, b, k);
        m.node.position.x += Math.cos(ang) * orbit;
        m.node.position.y += Math.sin(ang * 1.3) * orbit * 0.7;
        m.node.position.z += Math.sin(ang) * orbit * 0.6;
        m.node.rotation.set(Math.sin(ang) * 0.5, -ang + Math.PI / 2, Math.cos(ang) * 0.4);
        m.node.scale.setScalar(size * Math.min(1, 0.4 + k * 2) * (t > 1.35 ? Math.max(0.001, 1 - (t - 1.35) / 0.3) : 1));
        if (k >= 1 && !m.hits) {
          m.hits = 1;
          landed++;
          w.strike(1 / count, m.node.position.clone(), landed === count);
        }
      }
      if (t > 1.7) {
        members.slice(1).forEach((m) => m.node.removeFromParent());
        return true;
      }
      return false;
    };
  },

  bomb(w, weapon, r) {
    let t = 0;
    const from = w.hold(new Vector3());
    const to = new Vector3();
    const size = (heldSize(r) + r.size * 0.12) * w.boost;
    w.heroPose("throw");
    w.sound.whoosh(0.7);
    let blown = false;
    return (dt) => {
      t += dt;
      const k = Math.min(1, t / 0.55);
      if (!blown) {
        w.foot(to).addScaledVector(w.facing(a), 1.9 * w.big).setY(0.7);
        weapon.root.position.lerpVectors(from, to, k);
        weapon.root.position.y += Math.sin(k * Math.PI) * 3.4;
        weapon.root.rotation.set(k * 6, k * 3, 0);
        const fuse = Math.max(0, t - 0.55);
        weapon.root.scale.setScalar(size * (1 + fuse * 1.4 + Math.sin(fuse * 60) * 0.06));
      }
      if (t > 0.92 && !blown) {
        blown = true;
        weapon.root.visible = false;
        w.sound.boom();
        const big = (1 + r.size * 0.22) * w.boost;
        const at = b.copy(to).setY(1.6);
        w.impact(0.12, true);
        w.particles.explode(at, 3 * big, r.el === "none" ? "#ff8a2a" : ELEMENT_COLOR[r.el]!, 1.05);
        w.particles.burst({ at, bit: "puff", count: 8, color: [P.dust, P.soot], speed: 9 * big, size: 1, gravity: -2, drag: 2.5, grow: 1.4, life: 0.9 });
        w.particles.burst({ at, bit: "shard", count: 18, color: r.parts.map((p) => p.color).concat(P.bulb), speed: 16, size: 0.4, life: 1.3, gravity: 20 });
        w.particles.ring(at, 8 * big, P.bulb, 0.5);
        w.strike(1, w.bossAim(new Vector3()), true);
      }
      return t > 1.6;
    };
  },

  trap(w, weapon, r) {
    let t = 0;
    const from = w.hold(new Vector3());
    const to = w.foot(new Vector3()).addScaledVector(w.facing(a), 0.6).setY(0.5);
    const size = (heldSize(r) + 0.8) * w.boost;
    w.heroPose("throw");
    w.sound.whoosh(0.6);
    let snapped = false;
    let after: Step | null = null;
    return (dt) => {
      if (after) return after(dt);
      t += dt;
      const k = Math.min(1, t / 0.42);
      if (!snapped) w.foot(to).addScaledVector(w.facing(a), 0.6).setY(0.5);
      weapon.root.position.lerpVectors(from, to, 1 - Math.pow(1 - k, 2));
      weapon.root.position.y += Math.sin(k * Math.PI) * 1.4;
      weapon.root.rotation.set(0, k * 9, 0);
      const wind = Math.max(0, t - 0.42);
      weapon.root.scale.set(size * (1 + wind * 0.5), size * (1 - wind * 0.9), size * (1 + wind * 0.5));
      if (t > 0.78 && !snapped) {
        snapped = true;
        weapon.root.scale.setScalar(size * 1.1);
        w.strike(1, b.set(to.x, 0.6 + 1.2 * w.big, to.z), true);
        w.particles.ring(to, 5.5, ELEMENT_COLOR[r.el]!, 0.5);
        after = debris(w, weapon, new Vector3((Math.random() - 0.5) * 5, 10, 5));
      }
      return false;
    };
  },

  charge(w, weapon, r) {
    let t = 0;
    let hit = false;
    const size = (2.2 + r.size * 0.42) * w.boost;
    const dir = w.facing(new Vector3());
    const side = new Vector3(dir.z, 0, -dir.x);
    const foot = w.foot(new Vector3());
    // Comes in past the hero, hits, and tumbles out over the far side.
    // Keep the approach to one side of the thrower, clear of the lens.
    const start = foot.clone().addScaledVector(dir, 7).addScaledVector(side, 10);
    const mid = foot.clone().addScaledVector(dir, 1.4);
    const end = foot.clone().addScaledVector(dir, -15).addScaledVector(side, -5);
    const holdAt = w.hold(new Vector3());
    w.heroPose("throw");
    w.sound.beam("fire");
    return (dt) => {
      t += dt;
      if (t < 0.2) {
        weapon.root.position.copy(holdAt).addScaledVector(Y, t * 22);
        weapon.root.scale.setScalar(heldSize(r) * (1 - t * 4));
        return false;
      }
      const k = (t - 0.2) / 0.62;
      const node = weapon.root;
      const first = k < 1;
      if (first) w.foot(mid).addScaledVector(dir, 1.4);
      const p = first ? Math.pow(k, 1.5) : Math.min(1, (k - 1) / 0.9);
      const from = first ? start : mid;
      const to = first ? mid : end;
      node.position.lerpVectors(from, to, p);
      node.position.y = size * 0.34 + Math.abs(Math.sin(t * 19)) * 0.3 + (first ? 0 : Math.sin(p * Math.PI) * 5);
      node.rotation.set(Math.sin(t * 21) * 0.07 - (first ? 0 : p * 2.4), Math.atan2(to.x - from.x, to.z - from.z), Math.sin(t * 17) * 0.05);
      node.scale.setScalar(size * (first ? 0.64 + 0.36 * p : 1));
      w.cam.shake(0.06);
      w.particles.burst({ at: a.copy(node.position).setY(0.3), bit: "puff", count: 1, color: [P.tooth, P.floorDark], speed: 2, size: 0.8, gravity: -1, grow: 1.6, life: 0.5 });
      if (!first && !hit) {
        hit = true;
        w.strike(1, w.bossAim(b).setY(1 + w.big), true);
      }
      return k > 1.9;
    };
  },

  guard(w, weapon, r) {
    let t = 0;
    const from = w.hold(new Vector3());
    const size = heldSize(r) * w.boost;
    w.sound.heal();
    w.guard();
    let hit = false;
    return (dt) => {
      t += dt;
      w.heroBase(a);
      const ang = t * 5;
      const k = Math.min(1, t / 0.3);
      b.set(a.x + Math.cos(ang) * 1.5, a.y + 1.4, a.z + Math.sin(ang) * 1.5);
      weapon.root.position.lerpVectors(from, b, k);
      weapon.root.rotation.set(0, -ang, 0);
      weapon.root.scale.setScalar(size * (t > 1.2 ? Math.max(0.001, 1 - (t - 1.2) / 0.4) : 1));
      if (t > 0.5 && !hit) {
        hit = true;
        w.particles.ring(a, 7, "#ff9db0", 0.6);
        w.particles.element("light", b, 10, 1);
        w.strike(1, w.bossAim(new Vector3()), true);
      }
      return t > 1.6;
    };
  },

  power: playScene,
};

/**
 * A layer for everything one attack draws. It goes when the weapon goes, so an attack that somebody knocks out of the
 * hands leaves nothing hanging in the air.
 */
export function layered(world: ActWorld, weapon: BuiltWeapon): ActWorld {
  const root = new Group(), { dispose } = weapon;
  world.root.add(root);
  weapon.dispose = () => {
    dispose();
    clearProps(root);
  };
  return { ...world, root };
}

export function performAttack(around: ActWorld, weapon: BuiltWeapon, recipe: Recipe): Step {
  const world = layered(around, weapon);
  if (recipe.boost) return empower(world, weapon, recipe);
  return recipe.move ? performMove(world, weapon, recipe) : ACTS[recipe.atk](world, weapon, recipe);
}

export { heldSize };
