import { MathUtils, Vector3 } from "three";
import { BARE, FIST, FISTS, FROM_ABOVE, itemHurt, itemOf, type Grip } from "../../../shared/items";
import type { Recipe } from "../../../shared/recipe";
import { heroClips } from "../actors/hero";
import { sightOf } from "../aim";
import { FIRST_GRAB_MS } from "../../../shared/pace";
import { ELEMENT_COLOR, P } from "../gfx/palette";
import { Blows } from "../weapons/blows";
import type { BuiltWeapon } from "../weapons/builder";
import { Things, type Thing } from "../weapons/things";
import type { Fighter } from "./fighter";
import type { Studio } from "./studio";
import { AUTO, DEEDS, type Aim, type Deed } from "./track";
import type { Line, Word } from "./types";

/** What the match lends to the hands. */
export interface Bout {
  me: Fighter;
  /** Six in one ring, not two. */
  crowd: boolean;
  /** Everybody whom `f` can hurt. */
  foes(f: Fighter): readonly Fighter[];
  of(seat: number): Fighter;
  live(by?: Fighter): boolean;
  /** Does this browser move that fighter, and judge what hits them? */
  owns(f: Fighter): boolean;
  aim(f: Fighter): Aim;
  known: ReadonlyMap<string, Word>;
  hurt(who: Fighter, from: Vector3, amount: number, hard: boolean, recipe: Recipe): void;
  number(who: Fighter, change: number): void;
  ache(amount: number): void;
  toll(by: Fighter, foe: Fighter, amount: number, recipe: Recipe): void;
  /** The part of an attack that gets through to somebody. */
  share(foe: Fighter, recipe: Recipe): number;
  /** What a domain does for the bare hands of its owner. */
  knuckles(by: Fighter): number;
  perfect(foe: Fighter): void;
  /** One of my blows landed on another player, as far as this screen can tell. `lands` says whether it would hit somebody who stands there. */
  saw(foe: Fighter, id: string | null, much: number, lands: (at: Vector3) => boolean, deed: number): void;
  /** They answered it with a roll or a parry. */
  excuse(foe: Fighter, deed: number): void;
  /** It went out under another number. */
  renumber(from: number, to: number): void;
  /** Holds my health bar still until the server has counted what happened to `who`. */
  count(told: Promise<void>, who: Fighter): void;
  /** Does it happen to me or because of me? What the others do to each other is quieter. */
  close(by: Fighter, foe: Fighter): boolean;
}

/** Meters the picture of the other player may be behind. It counts in favor of whoever swings. */
const LAG = 0.45;
/** Shots that arrive within this time are told to the server together. */
const TELL = 0.18;

/** The same number for the same word in both browsers. */
const numberOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 999983, 7);
const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);

interface Hands {
  /** Seconds until the next use. */
  wait: number;
  combo: number;
  rested: number;
  /** The button is down, or was pressed a blink too early. */
  down: boolean;
  tapped: number;
  /** When a fighter of another browser may strike again, and with which blow it did last. */
  ready: number;
  last: number;
}
const rested = (): Hands => ({ wait: 0, combo: 0, rested: 9, down: false, tapped: 0, ready: 0, last: -1 });

/** The newest use of the hands of one fighter, for the other browsers, and those that wait until it has gone out in a few samples. */
interface Out {
  deed: Deed | null;
  next: Deed[];
}
interface Owed {
  id: string;
  hits: number;
  upto: number;
  quiet: number;
  victim: Fighter;
}

/**
 * Fighting with what lies around: who picks up what, what the hands do with it, and who gets hurt. Words become things
 * here, and the server only learns what arrived. Whoever is attacked judges the hit, because that is where a roll happens.
 */
export class Brawl {
  readonly things: Things;
  /** What each fighter of this browser has to tell. */
  private outs = new Map<Fighter, Out>();
  private blows: Blows;
  private hands: Map<Fighter, Hands>;
  /** Server milliseconds, so a reload continues even if the wall clock changed. */
  private seq = 0;
  private words = new Map<number, string>();
  /** Dives left in each pair of wings, by word. */
  private dives = new Map<string, number>();
  /** Things that this browser changed before the server knew. Until it answers, its older news does not count. */
  private ahead = new Set<string>();
  private owed = new Map<string, Owed>();
  /** A perfect dodge counts once per thing. */
  private slipped = new Set<string>();
  /** My punches that the server has not counted yet. */
  private jabs: { amount: number; at: number; who: Fighter }[] = [];
  /** My blows whose parry or dodge this screen has shown already. */
  private seen = new Set<number>();

  constructor(private s: Studio, private line: Line, private bout: Bout) {
    const root = s.weapons, { particles, sound, cam, marks } = s;
    this.things = new Things({ root, particles, sound });
    this.blows = new Blows({ root, particles, sound, cam, marks, camera: s.stage.camera }, this.things);
    this.hands = new Map([bout.me, ...bout.foes(bout.me)].map((f) => [f, rested()]));
  }

  /** Is there health that the server has not taken off yet? */
  get owing(): boolean {
    for (const o of this.owed.values()) if (o.victim === this.bout.me) return true;
    return false;
  }

  /** The newest use of these hands, for the other browsers. */
  deedOf(f: Fighter): Deed | null {
    return this.outs.get(f)?.deed ?? null;
  }

  clear(): void {
    this.outs.clear();
    this.owed.clear();
    this.ends = [];
    this.ahead.clear();
    this.seen.clear();
    this.jabs = [];
    this.dives.clear();
    this.blows.clear();
    this.things.clear();
    for (const h of this.hands.values()) Object.assign(h, { ...rested(), rested: h.rested });
    this.s.hud.set({ held: null, near: null });
  }

  /** Out of a rumble: the hands open. */
  leave(f: Fighter): void {
    const thing = this.things.held(f), h = this.hands.get(f);
    if (h) Object.assign(h, rested());
    this.outs.delete(f);
    if (thing) this.things.knock(thing, f.base(new Vector3()).setY(0));
  }

  /** `who` lost health. The punch of mine that did it, if it was one: no word tells of those. */
  counted(lost: number, who: Fighter): number {
    this.jabs = this.jabs.filter((j) => this.line.now() - j.at < 1500);
    const i = this.jabs.findIndex((j) => j.who === who && Math.abs(j.amount - lost) <= 1);
    if (i < 0) return 0;
    const { amount } = this.jabs[i]!;
    this.jabs = this.jabs.filter((j, n) => n > i || j.who !== who);
    return amount;
  }

  /* ---------------- things ---------------- */

  /** A place for a thing in front of somebody who speaks: inside the ring and not in a car. */
  spot(by: Fighter): number[] {
    const to = this.bout.aim(by).at, { at } = by.runner, way = new Vector3(to.x - at.x, 0, to.z - at.z), far = way.length();
    const p = at.clone().addScaledVector(way.normalize(), Math.min(2.3, Math.max(1, far - 1.2)));
    this.settle(p);
    return [Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100];
  }
  private settle(p: Vector3): void {
    p.setY(0).clampLength(0, this.s.arena.size.ring - 0.8);
    this.s.arena.cover.block(p, 0.7);
  }

  /** The word is finished and it is something to hold. True when it went to the floor instead of into an attack. */
  catch(word: Word, model: BuiltWeapon, by: Fighter): boolean {
    const item = word.recipe && word.worth && !word.final ? itemOf(word.recipe, word.worth.amount) : null;
    if (!item || item.grip === "wings") return false;
    this.words.set(numberOf(word.id), word.id);
    const [x, z] = word.spot ?? this.spot(by);
    this.things.drop(word.id, word.recipe!, item, model, new Vector3(x, 0, z));
    if (by === this.bout.me) this.s.hud.set({ busy: null });
    return true;
  }
  /** Wings give dives. */
  soar(word: Word): void {
    this.words.set(numberOf(word.id), word.id);
    const left = Math.max(0, itemOf(word.recipe!, 1)!.uses - word.used);
    this.dives.set(word.id, Math.min(this.dives.get(word.id) ?? left, left));
  }

  /** What the server says about who holds what. */
  private agree(thing: Thing, word: Word): void {
    const { me } = this.bout, by = word.holder === null || this.bout.of(word.holder).out ? null : this.bout.of(word.holder);
    thing.used = Math.max(thing.used, Math.min(word.used, 998));
    if (word.used >= thing.item.uses) this.things.remove(thing, "break");
    else if (by && thing.holder !== by) this.things.give(thing, by);
    else if (!by && thing.holder) {
      if (thing.holder === me) this.s.popups.add("Disarmed", me.base(new Vector3()).setY(me.runner.at.y + 2.6), P.lip, 0.5, 1.2, 1);
      this.things.knock(thing, new Vector3(word.spot?.[0] ?? 0, 0, word.spot?.[1] ?? 0));
    }
  }

  /** Reaches for the closest thing. With something in the hand only on request, because the old one is gone then. */
  private reach(by: Fighter, swap: boolean): void {
    const { things } = this;
    if (by.down || by.act?.step || (!swap && things.held(by))) return;
    const thing = things.near(by.runner.at);
    if (!thing || this.ahead.has(thing.id)) return;
    // Whoever asked for it has the first moment for themselves. The server sees to that as well.
    const word = this.bout.known.get(thing.id);
    if (word && word.seat !== by.seat && word.used === 0 && this.line.now() < (word.readyAt ?? 0) + FIRST_GRAB_MS) return;
    this.ahead.add(thing.id);
    things.give(thing, by);
    void this.line.take(thing.id, by.seat).then(() => this.ahead.delete(thing.id));
  }
  swap(): void {
    if (this.bout.live(this.bout.me)) this.reach(this.bout.me, true);
  }

  /* ---------------- using them ---------------- */

  /** The button goes down or up. */
  pull(by: Fighter, down: boolean): void {
    const h = this.hands.get(by)!;
    h.down = down;
    if (down) h.tapped = 0.22;
  }

  /** What a practice partner needs to know: what it holds, what lies closest, and whether it could dive. */
  read(by: Fighter): { held: Thing | null; floor: Vector3 | null; dives: boolean } {
    const held = this.things.held(by);
    return { held, floor: held ? null : (this.things.near(by.runner.at, 9)?.at ?? null), dives: this.wings(by) !== null };
  }

  private wings(by: Fighter): { id: string; left: number } | null {
    if (!by.boosts.has("fly")) return null;
    for (const [id, left] of this.dives) if (left > 0 && this.bout.known.get(id)?.seat === by.seat) return { id, left };
    return null;
  }

  /** Where the hands of a fighter point right now, and whom that hits. */
  private target(by: Fighter, foe: Fighter, tolerance: number): { at: Vector3; hit: boolean; foe: Fighter } {
    const aim = this.bout.aim(by), { at: body, copy } = foe.boosts.guess, chest = body.clone().add(new Vector3(0, 1.1 * foe.boosts.size, 0));
    if (by === this.bout.me && aim.on !== AUTO) {
      const all = this.bout.foes(by), sight = sightOf(this.s.cam, by.runner.at, all.flatMap((f) => f.targets(tolerance)), this.s.arena.cover);
      let on = sight.on;
      for (const f of all) {
        const bodies = f.targets(tolerance).length;
        if (on < 0 || on >= bodies) {
          on -= on < 0 ? 0 : bodies;
          continue;
        }
        if (on > 0) this.pop(f, on - 1);
        return { at: sight.at, hit: on === 0, foe: f };
      }
      return { at: sight.at, hit: false, foe };
    }
    // Without a crosshair the hands guess. Far away and fast is hard to hit.
    const far = by.runner.at.distanceTo(foe.runner.at), speed = foe.runner.vel.length(), wild = (by === this.bout.me ? 0.16 : 0.3) + far * 0.035 + speed * 0.05, a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * wild;
    const at = chest.clone().add(new Vector3(Math.sin(a) * r, Math.cos(a) * r, Math.cos(a) * r)), from = by.base(new Vector3()).setY(by.runner.at.y + 1.3), open = this.s.arena.cover.stops(from, at);
    if (open < 1) return { at: from.lerp(at, open), hit: false, foe };
    if (copy >= 0) {
      if (r < 0.42) this.pop(foe, copy);
      return { at, hit: false, foe };
    }
    return { at, foe, hit: r < 0.42 * foe.boosts.size + tolerance && !(foe.boosts.has("ghost") && Math.random() < 0.6) };
  }

  /** In a crowd the player strikes whoever is right in front, not only the one they had in mind. */
  private inReach(by: Fighter, reach: number): Fighter {
    const { bout } = this, { at } = by.runner;
    if (!bout.crowd || by !== bout.me) return by.foe;
    const { yaw } = this.s.cam, aim = bout.aim(by);
    let best = by.foe, least = reach + 1.6;
    if (aim.on !== -1 && flat(by.foe.runner.at, at) < least) return best;
    for (const f of bout.foes(by)) {
      const x = f.runner.at.x - at.x, z = f.runner.at.z - at.z, far = Math.hypot(x, z);
      if (far > least || (aim.on !== AUTO && x * Math.sin(yaw) + z * Math.cos(yaw) < far * 0.1)) continue;
      least = far;
      best = f;
    }
    return best;
  }

  /** A blade goes where the lens looks, not to the point under the crosshair, which may lie behind the rival. Somebody right in front is meant. */
  private before(by: Fighter, foe: Fighter, reach: number): Vector3 {
    const { at } = by.runner, { on } = this.bout.aim(by), near = (list: Vector3[]) => list.reduce((a, b) => (flat(b, at) < flat(a, at) ? b : a));
    // Of several people who look alike the closest one is meant.
    const chest = (by !== this.bout.me ? foe.boosts.guess.at : on === 0 ? foe.runner.at : near(foe.boosts.bodies)).clone().add(new Vector3(0, 1.1, 0));
    if (by !== this.bout.me || on === AUTO || on === 0) return chest;
    const { yaw } = this.s.cam, x = chest.x - at.x, z = chest.z - at.z, far = Math.hypot(x, z);
    if (far < reach + 1.6 && x * Math.sin(yaw) + z * Math.cos(yaw) > far * 0.1) return chest;
    return new Vector3(at.x + Math.sin(yaw) * 3, at.y + 1.1, at.z + Math.cos(yaw) * 3);
  }

  /** `dive` asks for the way down even with a gun in the hands. */
  use(by: Fighter, dive = false): void {
    const { bout, things } = this, h = this.hands.get(by)!, { foe, runner } = by;
    if (!bout.live(by) || h.wait > 0 || by.act || by.down || runner.stun > 0 || runner.busy) return;
    const thing = things.held(by), wings = this.wings(by), aim = bout.aim(by);
    h.tapped = 0;
    let deed: Omit<Deed, "seq"> | null = null;
    if (wings && runner.at.y > 0.5 && (dive || !thing || thing.item.grip === "melee")) {
      const item = itemOf(bout.known.get(wings.id)!.recipe!, 1)!, to = (aim.on === AUTO || aim.on === 0 ? (aim.on === 0 ? foe.runner.at : by === bout.me ? foe.boosts.middle : foe.boosts.guess.at).clone().addScaledVector(foe.runner.vel, 0.25) : aim.at.clone()).setY(0).sub(runner.at).setY(0).clampLength(0, 11).add(runner.at).setY(0).clampLength(0, this.s.arena.size.ring - 0.4);
      h.wait = item.pace;
      deed = { kind: "dive", word: numberOf(wings.id), use: item.uses - wings.left + 1, at: to, hit: false };
    } else if (dive) return;
    else if (!thing) {
      const step = h.rested > FIST.rest ? 0 : (h.combo + 1) % FISTS.length, at = this.before(by, this.inReach(by, FIST.reach), FIST.reach), way = new Vector3(at.x - runner.at.x, 0, at.z - runner.at.z), far = way.length();
      h.wait = FISTS[step]!.pace;
      deed = { kind: "punch", word: 0, use: step, at, hit: false };
      if (far > 1.1 && !runner.airborne) runner.lunge((way.x / far) * 5.5, (way.z / far) * 5.5);
    } else if (thing.used < thing.item.uses) {
      const { grip, pace, wide, reach } = thing.item, shot = grip === "melee" ? { at: this.before(by, this.inReach(by, reach), reach), hit: false, foe } : this.target(by, foe, wide);
      h.wait = pace;
      deed = { kind: grip === "melee" ? "swing" : grip === "rocket" ? "rocket" : "shot", word: numberOf(thing.id), use: thing.used + 1, at: shot.at, hit: shot.hit && by.runner.at.distanceTo(shot.foe.runner.at) < reach, ...(bout.crowd && { to: shot.foe.seat }) };
      if (grip === "melee" && !runner.airborne) {
        const way = new Vector3(shot.at.x - runner.at.x, 0, shot.at.z - runner.at.z), far = way.length();
        // A step into the blow, but not through the rival.
        if (far > 1.3) runner.lunge((way.x / far) * 6.5, (way.z / far) * 6.5);
      }
    }
    if (!deed) return;
    this.seq = Math.max(this.seq + 1, Math.floor(this.line.now()));
    const done: Deed = { ...deed, seq: this.seq };
    this.send(by, done);
    this.play(by, done);
  }

  /** Both hands share one clock. A relay batch can spend half a second early. */
  private timely(h: Hands, pace: number, step = -1): boolean {
    const now = this.line.now();
    let { ready } = h;
    if (step > 0) {
      // The first blow of a match may be lost as well. A missing blow still takes time. After a rest the series can start over.
      const first = (h.last + 1) % FISTS.length;
      for (let i = first > step ? 0 : first; i < step; i++) ready += FISTS[i]!.pace * 1000;
    }
    if (ready > now + 500) return false;
    h.ready = Math.max(now, ready) + pace * 1000;
    if (step >= 0) h.last = step;
    return true;
  }

  /** The same in all browsers: how it looks, and what happens when it arrives. */
  play(by: Fighter, d: Deed): void {
    const { bout, things, blows } = this, id = this.words.get(d.word) ?? "", thing = things.all.get(id) ?? null, h = this.hands.get(by)!;
    if (d.kind === "parry" || d.kind === "dodge") return this.answered(by, d);
    const remote = !bout.owns(by);
    // Whoever stands there when it lands is hit, one or several.
    const each = (lands: (foe: Fighter) => void) => () => bout.foes(by).forEach(lands);
    if (remote && (!Number.isSafeInteger(d.use) || d.use < 0)) return;
    if (d.kind === "punch") {
      const step = MathUtils.clamp(d.use, 0, FISTS.length - 1);
      if (remote && (step !== d.use || !this.timely(h, FISTS[step]!.pace, step))) return;
      by.squared = 0.45;
      h.combo = step;
      h.rested = -FISTS[step]!.pace;
      return void blows.punch(by, d.at, step, each((foe) => this.sweep(foe, (at) => this.facing(by, at, foe, d.at, FIST.reach)) || this.arrive(by, foe, d, null, "", this.faces(by, foe, d.at, FIST.reach))));
    }
    if (d.kind === "dive") {
      const word = bout.known.get(id), item = word?.recipe && itemOf(word.recipe, 1);
      if (!item) return;
      if (remote && (item.grip !== "wings" || word?.seat !== by.seat || d.use <= item.uses - (this.dives.get(id) ?? 0) || d.use > item.uses || !this.timely(h, item.pace))) return;
      by.squared = 0.45;
      this.dives.set(id, item.uses - d.use);
      return void blows.dive(by, d.at, item.reach, bout.owns(by), each((foe) => this.sweep(foe, (at) => flat(at, d.at) < item.reach) || this.arrive(by, foe, d, { recipe: word!.recipe!, item }, id, flat(foe.runner.at, d.at) < item.reach && foe.runner.at.y < 1)));
    }
    if (!thing) return;
    const { item } = thing, last = d.use >= item.uses;
    if (remote && (d.use <= thing.used || d.use > item.uses || d.kind !== (item.grip === "gun" ? "shot" : item.grip === "melee" ? "swing" : "rocket"))) return;
    if (thing.holder !== by) {
      // Their news is a moment old. In the meantime it was knocked out of that hand, or the server gave it to the other one.
      const holder = bout.known.get(id)?.holder;
      if (thing.hot > 0 || (holder !== undefined && holder !== null && holder !== by.seat)) return;
    }
    if (remote && !this.timely(h, item.pace)) return;
    if (thing.holder !== by) things.give(thing, by);
    by.squared = 0.45;
    thing.used = Math.max(thing.used, d.use);
    if (d.kind === "swing") {
      h.combo = h.rested > 0.9 ? 0 : h.combo + 1;
      if (remote) h.last = h.combo;
      h.rested = -item.pace;
      const at = blows.swing(by, thing, h.combo, d.at, each((foe) => this.sweep(foe, (at) => this.facing(by, at, foe, d.at, item.reach)) || this.arrive(by, foe, d, thing, id, this.faces(by, foe, d.at, item.reach))));
      if (by !== bout.me && !bout.me.out && flat(by.runner.at, bout.me.runner.at) < item.reach + 1) this.glint(by, at);
    } else if (d.kind === "rocket") blows.rocket(thing, d.at.clone().setY(Math.max(0.15, d.at.y)), (at) => each((foe) => this.sweep(foe, (copy) => flat(copy, at) < item.reach) || this.arrive(by, foe, d, thing, id, flat(foe.runner.at, at) < item.reach && Math.abs(foe.runner.at.y + 0.9 - at.y) < item.reach))());
    else {
      const foe = d.to === undefined ? by.foe : bout.of(d.to);
      let hit = d.hit && foe !== by;
      if (remote && hit) {
        // Check the body when the shot is shown, before the bullet starts travelling.
        const { size, wide } = foe.boosts, feet = foe.runner.at, drift = 0.3 * 14.2;
        const body = feet.clone().setY(MathUtils.clamp(d.at.y, feet.y, feet.y + 1.9 * size));
        hit = by.runner.at.distanceTo(feet) <= item.reach + drift + Math.max(0, wide) &&
          d.at.distanceTo(body) <= drift + item.wide + 0.42 * size + Math.max(0, wide);
      }
      blows.shot(thing, d.at, () => this.arrive(by, foe, d, thing, id, hit));
    }
    if (last) this.finish(thing);
  }

  /** The last one is out. A moment later the thing is, too. */
  private finish(thing: Thing): void {
    this.ahead.add(thing.id);
    let left = 0.42;
    this.ends.push((dt) => {
      if ((left -= dt) > 0) return false;
      if (this.things.all.has(thing.id)) {
        const at = thing.model.root.getWorldPosition(new Vector3()), mine = thing.holder === this.bout.me;
        this.things.remove(thing, "break");
        if (mine) this.s.popups.add(thing.item.grip === "melee" ? "Broken" : "Empty", at.setY(at.y + 0.9), P.dull, 0.46, 1.1, 1);
      }
      return true;
    });
  }
  private ends: ((dt: number) => boolean)[] = [];

  /** The moment to parry a blade is the moment it shines. */
  private glint(by: Fighter, seconds: number): void {
    const at = by.hero.rig.get("hood").getWorldPosition(new Vector3()).add(new Vector3(0, 0.35, 0));
    this.s.particles.burst({ at, bit: "snowflake", count: 1, color: "#ffffff", speed: 0.01, size: 1.4, gravity: 0, life: Math.max(0.16, seconds) });
    this.s.sound.tink();
  }

  /** A copy was hit. */
  private pop(foe: Fighter, copy: number): void {
    const at = foe.boosts.decoys[copy]?.clone();
    if (at && foe.boosts.pop(copy)) this.s.popups.add("Wrong one", at.setY(at.y + 2.5), P.teal, 0.5, 1.2, 1);
  }
  /** All copies in the way of a blow. It does not stop there. */
  private sweep(foe: Fighter, touches: (at: Vector3) => boolean): false {
    foe.boosts.decoys.forEach((d, i) => d.y > -9 && touches(d) && this.pop(foe, i));
    return false;
  }

  /** Close enough, and in front of whoever swings. */
  private faces = (by: Fighter, foe: Fighter, toward: Vector3, reach: number): boolean => this.facing(by, foe.runner.at, foe, toward, reach);
  private facing(by: Fighter, b: Vector3, foe: Fighter, toward: Vector3, reach: number): boolean {
    const a = by.runner.at, x = toward.x - a.x, z = toward.z - a.z, fx = b.x - a.x, fz = b.z - a.z, far = Math.hypot(fx, fz);
    if (far > reach + foe.boosts.wide + by.boosts.wide + (this.bout.owns(by) && this.bout.owns(foe) ? 0 : LAG) || Math.abs(b.y - a.y) > 1.8) return false;
    return far < 0.8 || (x * fx + z * fz) / (Math.max(0.01, Math.hypot(x, z)) * far) > 0.34;
  }

  /** It gets there. `aimed` says whether it was meant well. The rest is up to whoever stands there. */
  private arrive(by: Fighter, foe: Fighter, d: Deed, what: Pick<Thing, "recipe" | "item"> | null, id: string, aimed: boolean): void {
    const { bout, s } = this, judge = bout.owns(foe), near = bout.close(by, foe), { el, mat } = what?.recipe ?? BARE;
    if (!aimed || !bout.live() || foe.down || by.out) return;
    const small = d.kind === "shot" && what!.item.uses > 11, at = foe.base(new Vector3()).add(new Vector3(0, 1.2 * foe.boosts.size, 0)), melee = d.kind === "swing" || d.kind === "punch" || d.kind === "dive";
    if (foe.runner.untouchable) {
      if (judge && foe.runner.sharp && id && !this.slipped.has(`${id} ${foe.seat}`)) {
        // A perfect one reaches the other screen as news of the word.
        this.slipped.add(`${id} ${foe.seat}`);
        this.settleUp(id, foe);
        void this.line.slip(id, foe.seat, "dodge", d.use, [0, 0]);
        bout.perfect(foe);
      } else if (!small) {
        if (near) s.popups.add("Dodged", at.clone().setY(at.y + 1.3), P.teal, 0.42, 1, 1);
        this.answer("dodge", by, foe, d);
      }
      return;
    }
    if (foe.parrying > 0 || foe.boosts.has("mirror")) return this.parried(by, foe, d, id, at, melee, judge);
    if (foe.shield > 0) {
      foe.shield = 0;
      if (near) s.popups.add("Blocked", at.clone().setY(at.y + 1.3), P.tooth, 0.5, 1.1, 1);
      s.sound.heal();
      return;
    }
    if (!judge && by === bout.me) {
      const lands = (p: Vector3) => {
        // They have to be where the shot went, and to stay there.
        if (d.kind === "shot") return flat(p, foe.runner.at) < 0.9 && flat(p, d.at) < 1.8 * foe.boosts.size;
        if (d.kind === "rocket" || d.kind === "dive") return flat(p, d.at) < what!.item.reach;
        return this.facing(by, p, foe, d.at, what?.item.reach ?? FIST.reach);
      };
      bout.saw(foe, what ? id : null, what ? 1 : (FISTS[d.use] ?? FISTS[0]).hurts, lands, d.seq);
    }
    const tone = el === "none" ? P.tooth : ELEMENT_COLOR[el]!, above = by.boosts.has("fly") && d.kind !== "dive" ? FROM_ABOVE : 1;
    const fist = what ? null : FISTS[d.use] ?? FISTS[0], amount = what ? itemHurt(what.item, 1, above * bout.share(foe, what.recipe)) : fist!.hurts * bout.share(foe, BARE) * bout.knuckles(by), hard = !small && amount > 3;
    s.particles.impact(at, small ? 0.5 : 0.8 + Math.min(1.2, amount / 14), tone);
    s.sound.hit(mat, (small ? 0.3 : 0.45 + amount / 40) * (near ? 1 : 0.4));
    if (melee) s.sound.smack((0.6 + amount / 30) * (near ? 1 : 0.4));
    if (by === bout.me) s.hud.set({ hit: s.hud.get().hit + 1 });
    if (hard && near) {
      s.freeze(0.03 + Math.min(0.05, amount / 300));
      s.cam.shake(foe === bout.me ? 0.35 : 0.16);
    }
    if (fist) {
      foe.hero.rig.play(heroClips.hurt);
      for (const m of foe.hero.skin) m.matter.uFlash.value = 0.5;
      if (foe === bout.me) s.pain(0.3);
      foe.hater = by;
      foe.sore = 0;
      if (!judge) {
        if (by === bout.me) this.jabs.push({ amount, at: this.line.now(), who: foe });
        return;
      }
      foe.runner.knock(by.runner.at, fist.push);
      foe.runner.stun = Math.max(foe.runner.stun, fist.stun);
      if (near) bout.number(foe, -amount);
      if (foe === bout.me) bout.ache(amount);
      bout.count(this.line.punch(d.use, foe.seat, by.seat), foe);
      return;
    }
    if (!what) return;
    foe.hater = by;
    foe.sore = 0;
    bout.hurt(foe, by.runner.at, amount, hard, what.recipe);
    if (d.kind === "dive" && judge) foe.runner.launch(6);
    if (!judge) return;
    if (!small && near) bout.number(foe, -amount);
    bout.toll(by, foe, amount, what.recipe);
    if (foe === bout.me) bout.ache(amount);
    const key = `${id} ${foe.seat}`, owed = this.owed.get(key) ?? { id, hits: 0, upto: 0, quiet: 0, victim: foe };
    this.owed.set(key, { ...owed, hits: owed.hits + 1, upto: Math.max(owed.upto, d.use), quiet: 0 });
    if (small && near && (owed.hits + 1) % 3 === 0) bout.number(foe, -amount * 3);
  }

  /** Arms up in time: a blade flies out of the hand, a dive ends badly, a bullet goes somewhere else. */
  private parried(by: Fighter, foe: Fighter, d: Deed, id: string, at: Vector3, melee: boolean, judge: boolean): void {
    const { s, bout } = this, thing = this.things.all.get(id);
    if (d.kind !== "shot" || !thing || thing.item.uses < 12) this.answer("parry", by, foe, d);
    // The server counts words and things, so only those use a mirror up. A bare hand bounces off it.
    if (d.kind !== "punch" && foe.boosts.has("mirror")) {
      foe.boosts.end("mirror");
      if (judge && d.kind === "shot") {
        this.settleUp(id, foe);
        bout.count(this.line.slip(id, foe.seat, "parry", d.use, [0, 0]), by);
      }
    }
    s.particles.impact(at, melee ? 1.4 : 0.8, P.tooth);
    s.particles.burst({ at, bit: "star", count: melee ? 16 : 6, color: ["#ffffff", P.bulb], speed: 12, size: 0.4, gravity: 8, life: 0.4 });
    const near = bout.close(by, foe);
    if (near) s.sound.tink();
    if (!melee) return;
    s.sound.hit("metal", near ? 1 : 0.4);
    if (near) s.popups.add("Parried", at.clone().setY(at.y + 1.4), P.tooth, 0.62, 1.3, 1);
    s.particles.ring(at, 2.2, P.bulb, 0.3, s.stage.camera.quaternion);
    if (near) {
      s.freeze(0.09);
      s.cam.shake(0.25);
    }
    by.hero.rig.play(heroClips.hurt);
    if (bout.owns(by)) {
      by.runner.knock(foe.runner.at, 9);
      by.runner.stun = Math.max(by.runner.stun, 0.6);
    }
    if (!judge) return;
    foe.parried();
    foe.hero.rig.play(heroClips.parry);
    if (foe === bout.me) {
      s.breathe(0.35);
      s.arena.crowd.cheer(0.9);
      s.sound.cheer(1);
    }
    if (d.kind === "dive") {
      const each = itemOf(bout.known.get(id)!.recipe!, 1)!.each;
      bout.number(by, -each);
      bout.count(this.line.slip(id, foe.seat, "parry", d.use, [0, 0]), by);
    } else if (thing && d.kind === "swing" && thing.used < thing.item.uses) {
      // It lands beside whoever parried, a good step away from the old owner.
      const way = foe.base(new Vector3()).sub(by.runner.at).setY(0).normalize(), to = foe.base(new Vector3()).addScaledVector(way, 0.6).add(new Vector3(-way.z, 0, way.x).multiplyScalar(this.seq % 2 ? 2 : -2));
      this.settle(to);
      this.things.knock(thing, to);
      this.ahead.add(id);
      this.settleUp(id, foe);
      void this.line.slip(id, foe.seat, "parry", d.use, [to.x, to.z]).then(() => this.ahead.delete(id));
    }
  }

  /**
   * The other screen sees my arms or my roll too late, about two trips of the news after its blow landed there.
   * So whoever was attacked tells it, and the attacker shows the same and pays for a parry.
   */
  private answer(kind: "parry" | "dodge", by: Fighter, foe: Fighter, d: Deed): void {
    const { bout } = this;
    if (bout.owns(by)) return void this.seen.add(d.seq);
    // Somebody else's fight. They tell each other.
    if (!bout.owns(foe)) return;
    this.seq = Math.max(this.seq + 1, Math.floor(this.line.now()));
    this.send(foe, { kind, seq: this.seq, word: d.seq, use: DEEDS.indexOf(d.kind), at: new Vector3(), hit: bout.crowd, ...(bout.crowd && { to: by.seat }) });
  }
  /** Each sample carries one deed, so a new one waits until the last has gone out at least twice. */
  private send(by: Fighter, d: Deed): void {
    const out = this.outs.get(by) ?? { deed: null, next: [] };
    this.outs.set(by, out);
    if (out.next.length || !this.sentLast(out)) out.next.push(d);
    else out.deed = d;
  }
  /** The fastest gun shoots every 65 ms. Its bullets go out once each, or the last ones would come seconds late. */
  private sentLast({ deed }: Out): boolean {
    return !deed || this.line.now() - deed.seq >= (deed.kind === "shot" ? 60 : 110);
  }
  /** Somebody answers one of my blows. */
  private answered(foe: Fighter, a: Deed): void {
    const { bout, s } = this, by = a.to === undefined ? foe.foe : bout.of(a.to), kind = DEEDS[a.use];
    if (!bout.owns(by) || this.seen.has(a.word) || !kind || !bout.live()) return;
    this.seen.add(a.word);
    bout.excuse(foe, a.word);
    const at = foe.base(new Vector3()).add(new Vector3(0, 1.2 * foe.boosts.size, 0));
    if (a.kind === "parry") return this.parried(by, foe, { seq: a.word, kind, word: 0, use: 0, at, hit: false }, "", at, kind === "swing" || kind === "punch" || kind === "dive", false);
    s.popups.add("Dodged", at.clone().setY(at.y + 1.3), P.teal, 0.42, 1, 1);
  }

  /* ---------------- frame ---------------- */

  update(dt: number, t: number): void {
    const { bout, things, s } = this;
    // Repeat for several relay batches, then retire the deed before a reconnect can replay it.
    for (const out of this.outs.values()) {
      if (out.deed && this.line.now() - out.deed.seq > 1500) out.deed = null;
      if (!out.next.length || !this.sentLast(out)) continue;
      // A new number, so the other side does not drop it as old. My blows remember theirs.
      const d = out.next.shift()!, old = d.seq;
      d.seq = this.seq = Math.max(this.seq + 1, Math.floor(this.line.now()));
      if (this.seen.has(old)) this.seen.add(d.seq);
      bout.renumber(old, d.seq);
      out.deed = d;
    }
    this.blows.update(dt);
    if (this.ends.length) {
      // A round can end in the middle of a step, and then there is a new list.
      const { ends } = this;
      let n = 0;
      for (const step of ends) if (!step(dt)) ends[n++] = step;
      ends.length = n;
    }
    for (const thing of things.all.values()) {
      const word = bout.known.get(thing.id);
      if (word && !this.ahead.has(thing.id)) this.agree(thing, word);
    }
    for (const [f, h] of this.hands) {
      h.wait = Math.max(0, h.wait - dt);
      h.tapped = Math.max(0, h.tapped - dt);
      h.rested += dt;
      if (f.out || !bout.owns(f) || !bout.live(f)) continue;
      this.reach(f, false);
      if (h.down || h.tapped > 0) this.use(f);
    }
    for (const o of this.owed.values()) {
      if ((o.quiet += dt) < TELL && o.hits < 6) continue;
      this.settleUp(o.id, o.victim);
    }
    things.update(dt, t, s.stage.camera.position);
    this.show();
  }

  /** Tells the server what has arrived. Before a dodge or a parry too, because that closes the count. */
  private settleUp(id: string, victim: Fighter): void {
    const key = `${id} ${victim.seat}`, o = this.owed.get(key);
    if (!o) return;
    this.owed.delete(key);
    this.bout.count(this.line.hit(id, victim.seat, o.hits, o.upto, this.spot(victim)), victim);
  }

  private show(): void {
    const { me } = this.bout, { hud } = this.s, held = this.things.held(me), wings = this.wings(me), near = held && this.things.near(me.runner.at);
    const old = hud.get().held;
    if (held) {
      const name = held.recipe.name, left = Math.max(0, held.item.uses - held.used);
      if (name !== old?.name || left !== old.left) hud.set({ held: { name, left, uses: held.item.uses, grip: held.item.grip as Grip } });
    } else if (wings) {
      if (old?.name !== "Dive" || wings.left !== old.left) hud.set({ held: { name: "Dive", left: wings.left, uses: 3, grip: "wings" } });
    } else if (old) hud.set({ held: null });
    if ((near?.recipe.name ?? null) !== hud.get().near) hud.set({ near: near?.recipe.name ?? null });
  }
}
