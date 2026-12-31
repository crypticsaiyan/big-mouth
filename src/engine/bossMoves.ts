import { MathUtils, Vector3, type Group } from "three";
import type { BossActor } from "./actors/boss";
import { EDGE, type Runner } from "./actors/runner";
import type { Sound } from "./audio/sound";
import { BossBrain, isSure, MOVE_TIMING, type Move } from "./bossBrain";
import type { CameraMan } from "./camera";
import type { Mark, Marks } from "./fx/marks";
import type { Particles } from "./fx/particles";
import { P } from "./gfx/palette";
import type { Cover } from "./world/cover";

/** What a boss needs to know and touch while it fights. */
export interface Duel {
  runner: Pick<Runner, "at" | "vel" | "untouchable">;
  /** Where the hero really is, whatever the boss believes. */
  hero: Vector3;
  marks: Marks;
  particles: Particles;
  sound: Sound;
  cam: CameraMan;
  weapons: Group;
  cover: Cover;
  /** Something to throw. */
  ammo(): Group;
  junk(): Group;
  /** Tries to hit the hero. `sure` when no roll, jump or trick gets out of it. */
  hurt(amount: number, from: Vector3, sure: boolean): void;
  /** Tells the player how to get out of this one. */
  warn(way: "jump" | "dodge" | "roll" | "brace" | null): void;
  crashed(): void;
}

const DAMAGE = { slam: 26, sweep: 22, toss: 18, debris: 15, wave: 16, charge: 28, leap: 30, hunt: 14, quake: 14 };
/** Seconds a boss roars before an attack that nobody dodges. Time to say something heavy that stops it. */
const ROAR = 0.8;
const VIOLET = "#b14dff";
/** Until this long before the hit, the boss still turns with you. After that it is committed. */
const COMMIT: Record<Move, number> = { slam: 0.27, sweep: 0.4, toss: 0.18, stomp: 0, charge: 0.18, leap: 0.3, hunt: 0, quake: 0 };

interface Action {
  kind: Move;
  t: number;
  hit: boolean;
  aim: number;
  marks: { mark: Mark; spread: number }[];
  shots: { node: Group; angle: number; done: boolean }[];
  drops: { x: number; z: number; at: number; node: Group | null; mark: boolean; done: boolean }[];
  waves: { at: number; hit: boolean }[];
  from: Vector3;
  to: Vector3;
  run: number;
  /** Meters a thrown thing or a charge gets: always past the hero, so the far end of the arena is no safe place. */
  far: number;
  /** A charge hits once. */
  struck: boolean;
}

/** A boss on its feet: it stalks you, circles, picks an attack for the distance and commits to it. */
export class BossMoves {
  private now: Action | null = null;
  readonly brain: BossBrain;
  /** Seconds left dazed after running into the wall. Free hits. */
  dazed = 0;
  /** Gifts make it stronger. */
  anger = 0;
  stage: 0 | 1 | 2 = 0;

  constructor(private boss: BossActor, private duel: Duel, ) {
    this.brain = new BossBrain(boss.id);
  }

  get attacking() {
    return this.now !== null;
  }
  /** Animations and timings run together, so a faster boss stays fair to read. */
  get tempo() {
    return this.brain.temper.tempo * (1 + this.stage * 0.06 + Math.min(this.anger, 4) * 0.05);
  }
  private get at() {
    return this.boss.root.position;
  }
  private bearing(): number {
    const { at } = this.duel.runner;
    return Math.atan2(at.x - this.at.x, at.z - this.at.z);
  }
  private distance(): number {
    const { at } = this.duel.runner;
    return Math.hypot(at.x - this.at.x, at.z - this.at.z);
  }
  private punish(kind: keyof typeof DAMAGE, from = this.at): void {
    this.duel.hurt(DAMAGE[kind] * this.brain.temper.strength * (1 + Math.min(this.anger, 4) * 0.12), from, kind === "hunt" || kind === "quake");
  }

  /** Drops whatever it was doing. */
  stop(): void {
    for (const s of this.now?.shots ?? []) s.node.removeFromParent();
    for (const d of this.now?.drops ?? []) d.node?.removeFromParent();
    this.now = null;
    this.at.y = 0;
    this.duel.marks.clear();
    this.duel.warn(null);
  }

  /** `calm` keeps it from starting anything new. */
  update(dt: number, calm: boolean): void {
    this.brain.tick(dt);
    if (this.dazed > 0) {
      this.dazed -= dt;
      if (this.dazed <= 0) this.boss.rig.stop(0.4);
      return;
    }
    if (this.now) this.play(this.now, dt * this.tempo);
    else {
      this.walk(dt);
      const move = calm ? null : this.brain.update(dt, this.stage, this.anger, this.distance());
      if (move) this.start(move);
    }
    // Two bodies cannot share a spot.
    const { at } = this.duel.runner;
    const gap = this.distance();
    if (gap < 1.7 && this.at.y < 1) {
      const a = this.bearing();
      at.x = this.at.x + Math.sin(a) * 1.7;
      at.z = this.at.z + Math.cos(a) * 1.7;
    }
  }

  private turn(goal: number, speed: number, dt: number): void {
    const { rotation } = this.boss.root;
    const off = MathUtils.euclideanModulo(goal - rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    rotation.y += MathUtils.clamp(off * 6, -speed, speed) * dt;
  }

  private step(x: number, z: number): boolean {
    this.at.x += x;
    this.at.z += z;
    const r = Math.hypot(this.at.x, this.at.z), edge = EDGE - 0.6;
    if (r <= edge) return false;
    this.at.x *= edge / r;
    this.at.z *= edge / r;
    return true;
  }

  private walk(dt: number): void {
    const { pace, reach } = this.brain.temper;
    const speed = pace * (1 + this.stage * 0.08 + Math.min(this.anger, 4) * 0.08);
    const gap = this.distance(), a = this.bearing();
    this.turn(a, 3.4, dt);
    let ahead = 0, side = 0;
    if (gap > reach + 10) ahead = speed * 2.4;
    else if (gap > reach + 5) ahead = speed * 1.9;
    else if (gap > reach + 0.8) ahead = speed;
    else if (gap < reach - 1.8) ahead = -speed * 0.5;
    else side = speed * 0.5 * this.brain.circling;
    this.duel.cover.block(this.at, 1.1);
    if (this.step((Math.sin(a) * ahead + Math.cos(a) * side) * dt, (Math.cos(a) * ahead - Math.sin(a) * side) * dt)) this.brain.circling *= -1;
  }

  private start(kind: Move): void {
    const { marks, sound, runner, warn } = this.duel;
    const { hit } = MOVE_TIMING[kind], sure = isSure(kind), roar = sure ? ROAR : 0;
    const life = (hit + roar) / this.tempo;
    const m: Action = { kind, t: -roar, hit: false, aim: this.bearing(), marks: [], shots: [], drops: [], waves: [], from: this.at.clone(), to: runner.at.clone().setY(0), run: 0, far: MathUtils.clamp(this.distance() + 3, 15.5, 24), struck: false };
    this.now = m;
    this.boss.rig.play(sure ? this.boss.clips.taunt : this.boss.clips[kind]);
    sound.warn();
    if (sure) sound.roar(ROAR);
    const mark = (made: Mark, spread = 0) => m.marks.push({ mark: made, spread });
    if (kind === "slam") mark(marks.lane(3.2, 0.8, 8.4, life));
    if (kind === "sweep") mark(marks.arc(0.8, 6.6, 2, life));
    if (kind === "toss") for (const spread of this.fan()) mark(marks.lane(1.9, 1.2, m.far, life), spread);
    if (kind === "charge") mark(marks.lane(2.9, 0.8, m.far + 0.5, life));
    if (kind === "leap") mark(marks.circle(3.4, life));
    if (kind === "hunt") mark(marks.circle(1.7, life, true));
    if (kind === "quake") mark(marks.circle(EDGE + 0.6, life, true));
    if (kind === "stomp") {
      for (let i = 0; i <= Math.min(this.stage, 1); i++) m.waves.push({ at: hit + i * 0.62, hit: false });
      const rubble = this.boss.id === "soup" ? 3 + this.stage * 2 : this.stage * 2;
      for (let i = 0; i < rubble; i++) m.drops.push({ x: 0, z: 0, at: hit + 0.75 + i * 0.26, node: null, mark: false, done: false });
    }
    warn(sure ? "brace" : kind === "sweep" || kind === "stomp" ? "jump" : kind === "leap" ? "roll" : "dodge");
    this.aim(m);
  }

  /** The Soup Giant and the Champion learn to throw three at once. */
  private fan(): number[] {
    return this.stage > 0 && this.boss.id !== "rustalot" ? [0, -0.34, 0.34] : [0];
  }

  private aim(m: Action): void {
    const { runner, hero } = this.duel;
    m.aim = this.bearing();
    if (m.kind === "leap") m.to.set(runner.at.x + runner.vel.x * 0.18, 0, runner.at.z + runner.vel.z * 0.18);
    for (const { mark, spread } of m.marks) {
      if (m.kind === "leap") mark.place(m.to.x, m.to.z);
      else if (m.kind === "hunt") mark.place(hero.x, hero.z);
      else if (m.kind === "quake") mark.place(0, 0);
      else mark.place(this.at.x, this.at.z, m.aim + spread);
    }
  }

  /** Breaks a broken column in reach. Returns true when there was one. */
  private wreck(x: number, z: number, reach: number): boolean {
    const at = this.duel.cover.smash(x, z, reach);
    if (!at) return false;
    this.dust(at.x, at.z, 12, 7, 1);
    this.duel.particles.burst({ at: at.clone().setY(1.2), bit: "shard", count: 22, color: ["#8d8a84", "#6d675e", "#a89f8c"], speed: 10, size: 0.42, gravity: 22, life: 1.1 });
    this.duel.sound.boom();
    this.duel.cam.shake(0.4);
    return true;
  }

  private dust(x: number, z: number, count: number, speed: number, size = 0.8): void {
    this.duel.particles.burst({ at: new Vector3(x, 0.25, z), bit: "puff", count, color: [P.tooth, P.floorDark], speed, size, gravity: 0, drag: 3.2, grow: 1.5, life: 0.65 });
  }

  /** Hero's place seen from the boss: meters ahead and to the side. */
  private seen(aim: number): { ahead: number; side: number; gap: number } {
    const { at } = this.duel.runner;
    const x = at.x - this.at.x, z = at.z - this.at.z, s = Math.sin(aim), c = Math.cos(aim);
    return { ahead: x * s + z * c, side: x * c - z * s, gap: Math.hypot(x, z) };
  }

  private play(m: Action, dt: number): void {
    const { runner, sound, cam, particles, warn } = this.duel;
    if (m.t < 0 && m.t + dt >= 0) this.boss.rig.play(this.boss.clips[m.kind === "hunt" ? "toss" : "stomp"]);
    m.t += dt;
    const { hit, total } = MOVE_TIMING[m.kind];
    const height = runner.at.y;
    if (m.t < hit - COMMIT[m.kind]) this.aim(m);
    this.turn(m.aim, 7, dt);
    const s = Math.sin(m.aim), c = Math.cos(m.aim);
    const lands = !m.hit && m.t >= hit;
    if (lands) {
      m.hit = true;
      // The advice against a sure attack stays until it arrives, because that is the moment to parry.
      if (!isSure(m.kind)) warn(null);
    }

    if (m.kind === "slam") {
      // A long step into the blow.
      if (m.t > hit - 0.3 && m.t < hit) this.step(s * 6.5 * dt, c * 6.5 * dt);
      if (lands) {
        cam.shake(0.55);
        sound.boom();
        for (let i = 0; i < 5; i++) this.dust(this.at.x + s * (2.6 + i * 1.4), this.at.z + c * (2.6 + i * 1.4), 3, 6);
        particles.ring(new Vector3(this.at.x + s * 5, 0.05, this.at.z + c * 5), 4.4, P.tooth, 0.4);
        this.wreck(this.at.x + s * 4, this.at.z + c * 4, 2);
        const h = this.seen(m.aim);
        if (h.ahead > -0.6 && h.ahead < 8 && Math.abs(h.side) < 1.9 && height < 1.4) this.punish("slam");
      }
    } else if (m.kind === "sweep") {
      if (m.t > hit - 0.35 && m.t < hit) this.step(s * 4 * dt, c * 4 * dt);
      if (lands) {
        sound.whoosh(1.6);
        cam.shake(0.25);
        for (let i = -4; i <= 4; i++) this.dust(this.at.x + Math.sin(m.aim + i * 0.45) * 5, this.at.z + Math.cos(m.aim + i * 0.45) * 5, 1, 3);
        const h = this.seen(m.aim);
        if (h.gap < 6.6 && Math.abs(Math.atan2(h.side, h.ahead)) < 2.05 && height < 0.5) this.punish("sweep");
      }
    } else if (m.kind === "toss") this.throwing(m, lands, hit, dt);
    else if (m.kind === "stomp") this.shaking(m, lands, dt);
    else if (m.kind === "hunt") this.hunting(m, lands, dt);
    else if (m.kind === "quake") this.boiling(m, lands);
    else if (m.kind === "charge") {
      if (lands) sound.whoosh(1.8);
      if (m.t >= hit && m.run >= 0) {
        const pace = 17 * dt;
        m.run += pace;
        const wall = this.step(s * pace, c * pace);
        if (Math.random() < 0.7) this.dust(this.at.x, this.at.z, 1, 2.5);
        cam.shake(0.035);
        if (this.seen(m.aim).gap < 2.1 && height < 2.2 && !m.struck) {
          m.struck = true;
          this.punish("charge");
        }
        const stone = this.wreck(this.at.x + s * 0.6, this.at.z + c * 0.6, 0.9);
        if (wall || stone) {
          // You made it miss and run into stone: it pays for that.
          this.stop();
          this.dazed = 2.6;
          this.boss.rig.play(this.boss.clips.dizzy);
          sound.boom();
          cam.shake(0.8);
          this.dust(this.at.x, this.at.z, 16, 9, 1);
          this.duel.crashed();
          return;
        }
        if (m.run > m.far + 3.5) {
          m.run = -1;
        }
      }
    } else {
      const k = MathUtils.clamp((m.t - 0.46) / (hit - 0.46), 0, 1);
      if (m.t >= 0.46 && m.t - dt < 0.46) {
        m.from.copy(this.at);
        sound.whoosh(1.4);
        this.dust(this.at.x, this.at.z, 8, 6);
      }
      if (k > 0 && !m.run) {
        this.at.lerpVectors(m.from, m.to, k);
        this.step(0, 0);
        this.at.y = 4 * 5.2 * k * (1 - k);
      }
      if (lands) {
        m.run = 1;
        this.at.y = 0;
        cam.shake(0.9);
        sound.boom();
        this.dust(this.at.x, this.at.z, 18, 11, 1);
        particles.ring(new Vector3(this.at.x, 0.05, this.at.z), 6, P.tooth, 0.45);
        this.wreck(this.at.x, this.at.z, 2.4);
        if (this.distance() < 3.5 && height < 1.1) this.punish("leap");
        if (this.stage > 0) m.waves.push({ at: hit, hit: false });
      }
      this.surge(m);
    }
    const flying = m.shots.some((x) => !x.done) || m.drops.some((d) => !d.done) || m.waves.some((w) => (m.kind === "quake" ? !w.hit : (m.t - w.at) * 10.5 < 14));
    if (m.t >= total && !flying) this.stop();
  }

  /** Out and back like a boomerang, so the way home counts too. */
  private throwing(m: Action, lands: boolean, hit: number, dt: number): void {
    const { runner, weapons, sound, ammo } = this.duel;
    if (lands) {
      for (const spread of this.fan()) {
        const node = ammo();
        weapons.add(node);
        m.shots.push({ node, angle: m.aim + spread, done: false });
      }
      m.from.copy(this.at);
      sound.whoosh(1.3);
    }
    const k = (m.t - hit) / 1.45;
    for (const x of m.shots) {
      if (x.done) continue;
      const r = 1.6 + Math.sin(Math.min(k, 1) * Math.PI) * (m.far - 1.5);
      const home = k > 0.5 ? this.at : m.from;
      x.node.position.set(home.x + Math.sin(x.angle) * r, 1.0 + Math.sin(k * 9) * 0.1, home.z + Math.cos(x.angle) * r);
      x.node.rotation.y += dt * 17;
      if (m.run === 0 && Math.hypot(x.node.position.x - runner.at.x, x.node.position.z - runner.at.z) < 1.2 && runner.at.y < 1.2 && !runner.untouchable) {
        m.run = 1;
        this.punish("toss", x.node.position);
      }
      // Hide behind a stone and the stone takes it.
      if (k >= 1 || this.wreck(x.node.position.x, x.node.position.z, 0.5)) {
        x.done = true;
        x.node.removeFromParent();
      }
    }
  }

  /** Follows the hero through the air, around stones and past decoys, faster and faster until it is there. */
  private hunting(m: Action, lands: boolean, dt: number): void {
    const { hero, weapons, sound, ammo, particles, cam, warn } = this.duel;
    if (lands) {
      const node = ammo();
      this.boss.hand(node.position);
      weapons.add(node);
      m.shots.push({ node, angle: 0, done: false });
      sound.whoosh(1.5);
    }
    for (const x of m.shots) {
      if (x.done) continue;
      const { position } = x.node, way = new Vector3(hero.x, hero.y + 1.1, hero.z).sub(position), left = way.length();
      const step = (8 + (m.t - MOVE_TIMING.hunt.hit) * 14) * dt;
      x.node.rotation.y += dt * 17;
      x.node.rotation.x += dt * 9;
      particles.burst({ at: position, bit: "puff", count: 1, color: [VIOLET, "#e3b8ff"], speed: 1, size: 0.5, gravity: 0, drag: 3, grow: 1.3, life: 0.4 });
      if (left > step + 0.7) {
        position.addScaledVector(way, step / left);
        continue;
      }
      x.done = true;
      x.node.removeFromParent();
      particles.burst({ at: position, bit: "shard", count: 12, color: [VIOLET, "#e3b8ff"], speed: 9, size: 0.4 });
      cam.shake(0.3);
      warn(null);
      this.punish("hunt", position);
    }
  }

  /** One wave from wall to wall, as high as anybody jumps. */
  private boiling(m: Action, lands: boolean): void {
    const { hero, marks, sound, cam, particles, warn } = this.duel;
    if (lands) {
      m.from.copy(this.at);
      m.waves.push({ at: m.t, hit: false });
      cam.shake(0.9);
      sound.boom();
      this.dust(this.at.x, this.at.z, 16, 11, 1);
    }
    for (const w of m.waves) {
      const r = 1 + (m.t - w.at) * 13;
      marks.wave(0, m.from.x, m.from.z, r, Math.max(0, 1 - r / (EDGE * 2.4)), true);
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2, x = m.from.x + Math.sin(a) * r, z = m.from.z + Math.cos(a) * r;
        if (Math.hypot(x, z) < EDGE) particles.burst({ at: new Vector3(x, 0.4 + Math.random() * 1.8, z), bit: "puff", count: 1, color: [VIOLET, "#e3b8ff"], speed: 1.5, size: 0.8, gravity: -3, drag: 2, grow: 1.5, life: 0.5 });
      }
      // It has passed over the hero, wherever they went.
      if (w.hit || r < Math.hypot(hero.x - m.from.x, hero.z - m.from.z)) continue;
      w.hit = true;
      warn(null);
      this.punish("quake", m.from);
    }
  }

  private shaking(m: Action, lands: boolean, dt: number): void {
    const { runner, marks, weapons, junk, sound, cam, particles } = this.duel;
    if (lands) {
      cam.shake(0.6);
      sound.boom();
      this.dust(this.at.x, this.at.z, 10, 9);
    }
    this.surge(m);
    for (const d of m.drops) {
      if (d.done) continue;
      const left = d.at - m.t;
      // Each stone aims at where you are when it lets go, so keep moving.
      if (!d.mark && left < 0.95) {
        d.mark = true;
        d.x = runner.at.x + runner.vel.x * 0.35;
        d.z = runner.at.z + runner.vel.z * 0.35;
        marks.circle(1.5, left / this.tempo).place(d.x, d.z);
      }
      if (left > 0.45) continue;
      if (!d.node) {
        d.node = junk();
        d.node.scale.multiplyScalar(0.8);
        weapons.add(d.node);
      }
      const k = Math.min(1, 1 - left / 0.45);
      d.node.position.set(d.x, 13 * (1 - k * k) + 0.4, d.z);
      d.node.rotation.x += dt * 9;
      if (k < 1) continue;
      d.done = true;
      d.node.removeFromParent();
      sound.land();
      cam.shake(0.16);
      particles.burst({ at: new Vector3(d.x, 0.4, d.z), bit: "shard", count: 7, color: this.boss.id === "soup" ? ["#d9622b", "#ffb347"] : ["#8d8a84", "#7a5236"], speed: 8, size: 0.35 });
      particles.ring(new Vector3(d.x, 0.05, d.z), 2, P.tooth, 0.3);
      if (Math.hypot(d.x - runner.at.x, d.z - runner.at.z) < 1.55 && runner.at.y < 1.6) this.punish("debris", new Vector3(d.x, 0, d.z));
    }
  }

  /** Shock waves run outward over the floor. Be in the air when they arrive. */
  private surge(m: Action): void {
    const { runner, marks } = this.duel;
    m.waves.forEach((w, i) => {
      const r = 1 + (m.t - w.at) * 10.5;
      if (r < 1 || r > 15) return;
      if (r < 1.4) m.from.copy(this.at);
      marks.wave(i, m.from.x, m.from.z, r, 1 - r / 16);
      const gap = Math.hypot(runner.at.x - m.from.x, runner.at.z - m.from.z);
      if (w.hit || Math.abs(gap - r) > 0.55) return;
      w.hit = true;
      if (runner.at.y < 0.45) this.punish("wave", m.from);
    });
  }
}
