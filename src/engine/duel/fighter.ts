import { Group, MathUtils, type Object3D, Quaternion, Vector3 } from "three";
import { statsFor } from "../../../shared/power";
import type { Element } from "../../../shared/recipe";
import { has, pace as paceOf, type Reason } from "../../../shared/reasons";
import { Boosted } from "../actors/boosted";
import { GRIP, heroClips, LEAPS, type Hero, type HeroPose } from "../actors/hero";
import { Runner } from "../actors/runner";
import type { Target } from "../aim";
import type { BuiltWeapon } from "../weapons/builder";
import type { Zone } from "../weapons/live";
import type { Holder } from "../weapons/things";
import { Forging } from "../weapons/forging";
import { readyOf, simmer } from "../weapons/moves/plays";
import type { Studio } from "./studio";
import type { Word } from "./types";
import { SIZE } from "../world/size";

/** What sticks to a body can be seen on it. */
const SHOWN: Partial<Record<Reason, Element>> = { burn: "fire", scorch: "fire", soak: "water", flood: "water", chill: "ice", shock: "electric", storm: "electric", venom: "poison", stuck: "sticky", bind: "sticky", rattle: "sound", night: "dark" };

/** What an attack has done to one fighter so far. In a rumble it can hurt several. */
export interface Toll {
  /** How much of it has hit, and how much of that the server knows. */
  share: number;
  told: number;
  /** Seconds since the server was last told. */
  quiet: number;
  missed: boolean;
  /** Sent back by a parry. The rest of it does nothing. */
  parried: boolean;
  /** It has hit once. */
  struck: boolean;
  /** Has already been praised for dodging it. */
  slick: boolean;
}

export interface Act {
  word: Word;
  weapon: BuiltWeapon;
  windup: number;
  time: number;
  step: ((dt: number) => boolean) | null;
  /** Whoever it goes for. Settled when it is let go. */
  target: Fighter;
  tolls: Map<Fighter, Toll>;
  /** Broken at the last moment: it plays, and does nothing. */
  dud?: boolean;
  /** Which copy it goes for when the rival has decoys, -1 for the real one. */
  fooled: number;
  /** The last hit is through. What still flies about is decoration. */
  spent: boolean;
  /** A big attack that both can run around in. Everything else that is big holds the stage alone. */
  live?: boolean;
  /** Where it is about to land, and in how many seconds. */
  zones: { zone: Zone; left: number }[];
  /** Pointed at an empty place. Null while it goes after somebody. */
  fixed: Vector3 | null;
}

/** What it has done to `f`. */
export function tollOf(a: Act, f: Fighter): Toll {
  let toll = a.tolls.get(f);
  if (!toll) a.tolls.set(f, (toll = { share: 0, told: 0, quiet: 0, missed: false, parried: false, struck: false, slick: false }));
  return toll;
}

/** Weapons were sized to fight giants. In front of a person they would hide everything. */
export const HELD = 0.72;

/** Arms up for this long: the window of a parry. Then this long until the next try, and slow feet if it caught nothing. */
const PARRY = { window: 0.24, rest: 0.75 };

/** One person in the ring, whoever controls them: the feet, the word being forged and the attack it became. */
export class Fighter implements Holder {
  /** Whoever this one goes for. In a match between two that never changes. */
  foe!: Fighter;
  /** Knocked out of a rumble, and for how many seconds. */
  out = false;
  gone = 0;
  /** The last one who hurt this fighter, and how many seconds ago. */
  hater: Fighter | null = null;
  sore = 9;
  /** The meter was full when somebody last looked. */
  hot = false;
  readonly offset = new Vector3();
  /** Somebody has hold of this body and throws it. */
  held = false;
  /** Where it is held this frame, and how far it is turned over. */
  private thrown: { by: Vector3; turn: number } | null = null;
  private gaze = new Vector3();
  /** What this fighter looks and points at. */
  readonly eyes = new Vector3();
  /** Seconds in which the body turns to it even while running. */
  squared = 0;
  /** Where this fighter's attack is going, on the floor. It follows the rival, but slower than feet do. */
  readonly aim = new Vector3();
  forging: { anim: Forging; shout: string; word: Word | null } | null = null;
  act: Act | null = null;
  /** Words that arrived while the last one was still playing. */
  queue: Word[] = [];
  /** Seconds of protection from the next hit. */
  shield = 0;
  slow = 0;
  loudness = 0;
  down = false;
  /** What earlier hits left on this fighter, as the server tells it. */
  ails: readonly Reason[] = [];
  /** How fast the ground lets these feet go: somebody else's domain is hard to walk in. */
  ground = 1;
  /** Nothing moves for this long once the scene is over. */
  later = 0;
  /** Seconds left in which a hit is sent back, and until the arms are free again. */
  parrying = 0;
  private rest = 0;
  readonly boosts: Boosted;
  pose: HeroPose = "none";
  private poseTime = 0;
  /** Seconds in this pose. */
  get posed(): number {
    return this.poseTime;
  }
  private grip = 0;
  private hand = new Vector3();
  private shift = new Vector3();
  private glow = 0;

  /** Everything this fighter's attacks put into the world. */
  readonly stage = new Group();
  /** What is in the hands. Set by whoever keeps the floor. */
  carried: () => Object3D[] = () => [];

  /** Things to hold go to the floor instead of becoming an attack. Set by whoever keeps the floor. */
  letFall: (word: Word, weapon: BuiltWeapon) => boolean = () => false;

  constructor(readonly seat: number, readonly name: string, readonly hero: Hero, readonly runner: Runner, private s: Studio, changed: () => void) {
    this.boosts = new Boosted(hero, runner, { root: s.weapons, particles: s.particles }, changed);
    s.weapons.add(this.stage);
    this.boosts.things = () => [this.stage, ...(this.forging?.anim.shown ?? []), ...(this.act && !this.staged ? [this.act.weapon.root] : []), ...this.carried()];
  }

  private bodies: Target[] = [];
  /** In sight order, so a copy still has the same number after another one pops. */
  targets(tolerance = 0): readonly Target[] {
    const { size, decoys } = this.boosts;
    for (let i = 0; i <= decoys.length; i++) {
      const at = i ? decoys[i - 1]! : this.runner.at;
      const body = this.bodies[i] ??= { at, tall: 0, wide: 0 };
      body.at = at;
      body.tall = 1.9 * size;
      body.wide = 0.36 * size + tolerance;
    }
    this.bodies.length = decoys.length + 1;
    return this.bodies;
  }

  get busy(): boolean {
    return this.forging !== null || this.act !== null || this.queue.length > 0;
  }
  /** Is a power of this fighter on stage? */
  get staged(): boolean {
    return this.act?.step != null && ((this.act.word.recipe!.atk === "power" && !this.act.live) || this.act.word.clash);
  }

  /** The word of a big attack that has not gone off yet. */
  get charging(): Word | null {
    const word = this.act ? (this.act.step ? null : this.act.word) : (this.forging?.word ?? null);
    return word?.goesAt && !word.final && word.outcome !== "broken" ? word : null;
  }
  /** Hurt too much: the attack falls apart in the hands. */
  shatter(): void {
    this.hush();
    this.act?.weapon.dispose();
    this.act = null;
    this.setPose("none");
    this.hero.rig.play(heroClips.hurt);
  }

  /** The hands belong to a spoken attack. */
  get occupied(): boolean {
    return this.act !== null;
  }
  /** Lasts one frame, so whoever throws calls it on every one. */
  toss(by: Vector3, turn: number): void {
    this.thrown = { by, turn };
  }
  toward = (out: Vector3): Vector3 => out.copy(this.eyes);

  /** To the starting place: across from each other, or six on a circle with their faces to the middle. */
  corner(total = 2): void {
    if (total > 2) {
      const way = (this.seat / total) * Math.PI * 2, far = this.s.arena.size.corner * 1.35;
      this.runner.reset(Math.sin(way) * far, Math.cos(way) * far, way > 0 ? way - Math.PI : Math.PI);
    } else {
      const side = this.seat === 0 ? 1 : -1;
      this.runner.reset(0, SIZE.corner * side, side > 0 ? Math.PI : 0);
    }
    this.offset.set(0, 0, 0);
    this.shield = this.slow = this.parrying = this.rest = 0;
    this.later = 0;
    this.ground = 1;
    this.ails = [];
    this.boosts.clear();
    this.down = false;
    this.setPose("none");
    this.hero.rig.stop(0.2);
  }

  setPose(pose: HeroPose): void {
    this.pose = pose;
    this.poseTime = 0;
    if (pose !== "none") this.hero.rig.play(heroClips[pose]);
  }

  /** Beside the right shoulder, and in the hands once the weapon exists. */
  hold = (out: Vector3): Vector3 => {
    const yaw = this.runner.heading, { at } = this.runner;
    out.set(at.x + Math.sin(yaw) * 0.4 - Math.cos(yaw) * 1.5, at.y + 2.1, at.z + Math.cos(yaw) * 0.4 + Math.sin(yaw) * 1.5);
    if (this.grip < 0.01 || !this.act) return out;
    const size = this.act.weapon.root.scale.x, { rig } = this.hero;
    const hand = rig.get("handR").getWorldPosition(this.hand);
    if (GRIP[this.pose] === 2) hand.lerp(rig.get("handL").getWorldPosition(this.shift), 0.5).add(this.shift.set(Math.sin(yaw) * 0.3 * size, 0, Math.cos(yaw) * 0.3 * size));
    else hand.add(this.shift.set(-Math.cos(yaw) * 0.2 * size, 0.16 + 0.36 * size, Math.sin(yaw) * 0.2 * size));
    return out.lerp(hand, this.grip);
  };
  base = (out: Vector3): Vector3 => out.copy(this.runner.at);
  private mouth = (out: Vector3): Vector3 => this.hero.muzzle.getWorldPosition(out);

  /** The letters leave the mouth before the server has answered. */
  open(shout: string, word: Word | null): void {
    this.forging = { anim: new Forging(this.s.weapons, shout, this.hold, this.mouth, this.s.particles, this.s.sound), shout, word: null };
    if (word) this.know(word);
  }

  /** The server knows this word now, and perhaps already what it is. */
  know(word: Word): void {
    const f = this.forging!;
    f.word = word;
    if (word.recipe) f.anim.supply(word.recipe, word.final ? 1.7 : HELD);
  }

  hush(): void {
    this.forging?.anim.cancel();
    this.forging = null;
  }

  drop(): void {
    this.hush();
    this.act?.weapon.dispose();
    this.act = null;
    this.queue = [];
    this.offset.set(0, 0, 0);
    this.setPose("none");
  }

  /** Letters and wind-up. Returns the act on the frame it should let go. */
  prepare(dt: number, lens: Quaternion): Act | null {
    if (this.forging) {
      const weapon = this.forging.anim.update(Math.max(dt, 0.004), lens);
      const { word } = this.forging;
      if (!weapon || !word?.recipe || !word.worth) return null;
      const attack = word.worth.side === "foe";
      if (this.letFall(word, weapon)) {
        this.forging = null;
        return null;
      }
      this.act = { word, weapon, windup: word.final ? 0.75 : attack ? statsFor(word.recipe).windup : 0.45, time: 0, step: null, target: this.foe, tolls: new Map(), fooled: -1, spent: false, zones: [], fixed: null };
      this.forging = null;
      if (word.goesAt && !word.final) this.setPose("invoke");
      else if (attack && word.recipe.atk !== "power") this.setPose(readyOf(word.recipe));
      return null;
    }
    const a = this.act;
    if (!a || a.step) return null;
    a.time += dt;
    const { root } = a.weapon, { recipe } = a.word, omen = this.charging !== null;
    // The ball over the head stands for it until it goes off.
    root.visible = !(omen && recipe!.atk === "power");
    if (!a.weapon.carry) {
      this.hold(root.position);
      const k = Math.min(1, a.time / a.windup);
      root.position.y += Math.sin(k * Math.PI) * 0.15 + (Math.random() - 0.5) * (recipe!.wt - 1) * 0.04 * k;
      root.rotation.y += dt * (1 + k * 4);
    }
    if (!omen && Math.random() < dt * 18) simmer(this.boosts.particles, recipe!, root.position);
    return a.time >= a.windup ? a : null;
  }

  /** Throws the arms up. Only a blow that lands in the next blink comes back. */
  parry(): boolean {
    if (has(this.ails, "clumsy") || this.rest > 0 || this.down || this.runner.stun > 0 || this.runner.busy || LEAPS.has(this.pose)) return false;
    this.parrying = PARRY.window;
    this.rest = PARRY.rest;
    this.hero.rig.play(heroClips.parry);
    return true;
  }
  /** It worked: no waiting. */
  parried(): void {
    this.parrying = this.rest = 0;
  }

  /** A color all over the body that fades, for ice, fire and presents. */
  paint(color: string, seconds: number): void {
    this.glow = seconds;
    for (const m of this.hero.skin) {
      m.matter.uStatusColor.value.set(color);
      m.matter.uStatus.value = 0.8;
    }
  }

  /** Feet, body and face. `others` are all who stand in the same ring. `active` is false while this fighter may not move. */
  update(dt: number, real: number, t: number, yaw: number, others: readonly Fighter[], active: boolean, ghost: ((dt: number) => number) | null): void {
    const { at } = this.runner, rival = this.foe, foe = rival.runner.at, slowed = others.some((o) => o.boosts.has("slow"));
    this.sore += dt;
    const point = this.act?.step ? this.aim : this.eyes;
    const goal = Math.hypot(point.x - at.x, point.z - at.z) > 0.4 ? Math.atan2(point.x - at.x, point.z - at.z) : this.runner.heading;
    const occupied = this.act !== null || (this.pose !== "none" && this.poseTime < 0.5) || this.squared > 0 || this.hero.wield === "gun";
    this.squared = Math.max(0, this.squared - dt);
    this.shield = Math.max(0, this.shield - dt);
    this.slow = Math.max(0, this.slow - dt);
    this.parrying = Math.max(0, this.parrying - dt);
    this.rest = Math.max(0, this.rest - dt);
    this.runner.rooted = has(this.ails, "root");
    let mouth = this.loudness;
    this.runner.floor = this.s.arena.cover.floor(at);
    if (ghost) mouth = ghost(dt);
    else {
      const pace = (this.charging ? 0.5 : this.act && !this.act.step ? 0.72 : 1) * (this.slow > 0 ? 0.45 : 1) * (this.rest > 0 && !this.parrying ? 0.5 : 1) * this.boosts.run * this.ground * paceOf(this.ails) * (slowed ? 0.5 : 1);
      if (this.runner.update(dt, yaw, goal, active && !LEAPS.has(this.pose) && !this.down, pace, occupied)) this.puff(5);
      this.s.arena.cover.block(at, 0.45);
      for (const o of others) this.part(o.runner.at);
    }
    this.poseTime += dt;
    this.grip = MathUtils.damp(this.grip, GRIP[this.pose] ? 1 : 0, 13, dt);
    const { root } = this.hero;
    root.rotation.set(0, root.rotation.y, 0);
    if (this.thrown) this.runner.pose(this.thrown.by, this.thrown.turn);
    else this.runner.pose(this.offset);
    this.held = this.thrown !== null;
    this.thrown = null;
    root.scale.setScalar(1.12 * this.boosts.size);
    root.visible = true;
    this.hero.look = rival.boosts.center(this.gaze).setY(rival.runner.at.y + 1.6 * rival.boosts.size);
    this.hero.mouth = Math.max(this.forging ? 1 : this.act ? 0.75 : 0, mouth);
    if ((this.glow -= real) <= 0) for (const m of this.hero.skin) m.matter.uStatus.value *= Math.exp(-real * 6);
    for (const m of this.hero.skin) m.matter.uFlash.value *= Math.exp(-real * 13);
    if (this.shield > 0 && Math.random() < real * 16) this.s.particles.element("light", this.base(this.hand).add(this.shift.set((Math.random() - 0.5) * 1.4, Math.random() * 1.9, (Math.random() - 0.5) * 1.4)), 1, 0.45);
    if (slowed && Math.random() < real * 14) this.s.particles.burst({ at: this.base(this.hand).add(this.shift.set((Math.random() - 0.5) * 1.2, Math.random() * 1.8, (Math.random() - 0.5) * 1.2)), bit: "snowflake", count: 1, color: "#9d7bff", speed: 0.4, size: 0.26, gravity: 1.5, life: 0.6 });
    for (const ail of this.ails) {
      const el = SHOWN[ail];
      if (el && Math.random() < real * 13) this.s.particles.element(el, this.base(this.hand).add(this.shift.set((Math.random() - 0.5) * 0.9, 0.2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.9)), 1, 0.42);
    }
    this.hero.update(dt, t);
    this.boosts.focus.copy(point);
    this.boosts.update(dt, t);
    this.act?.weapon.carry?.(this.hero.rig, this.shift.copy(foe).setY(foe.y + 1.15));
  }

  /** Two people cannot stand in the same place. */
  private part(foe: Vector3): void {
    const { at } = this.runner, x = at.x - foe.x, z = at.z - foe.z, gap = Math.hypot(x, z);
    if (gap > 0.95 || gap < 0.001 || this.runner.busy) return;
    at.x = foe.x + (x / gap) * 0.95;
    at.z = foe.z + (z / gap) * 0.95;
  }

  puff(count: number): void {
    this.s.particles.burst({ at: this.base(this.shift).setY(this.runner.at.y + 0.1), bit: "puff", count, color: "#fff6ea", speed: 4, size: 0.45, gravity: 0, drag: 4, grow: 1.4, life: 0.35 });
  }
}
