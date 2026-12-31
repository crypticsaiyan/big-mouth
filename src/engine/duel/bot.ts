import { Vector3 } from "three";
import { BOOST_WORDS } from "../../../shared/boosts";
import { findRepeat, ideaKey } from "../../../shared/idea";
import { costOf, MANA } from "../../../shared/mana";
import { FIGHT_WORDS } from "../../../shared/moves";
import { has, openings } from "../../../shared/reasons";
import { inZone } from "../weapons/live";
import { playOf } from "../weapons/moves/plays";
import type { Brawl } from "./brawl";
import type { Fighter } from "./fighter";
import { temperOf, type Level, type Temper } from "./level";

const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
/** The big scenes, for whoever dares to say them. */
const POWERS = ["dimension slash", "domain expansion", "black hole", "time stop", "spirit bomb", "giant fist", "dragon summon"];
/** Worlds of its own. The only good answer to somebody else's. */
const DOMAINS = ["domain expansion", "infinite void", "shadow realm", "heavenly realm", "frozen realm", "nightmare realm"];
/** What the crowd yells when a player goes quiet: real moves first. */
export const IDEAS: readonly string[] = [...FIGHT_WORDS, ...POWERS];
/** What comes to the bot's mind: only words that are an attack or a boost. */
export const BOT_WORDS: readonly string[] = [
  ...FIGHT_WORDS, ...POWERS, ...DOMAINS, ...BOOST_WORDS,
  "left hook", "spinning kick", "shotgun", "katana", "bow and arrow", "ice punch", "water dragon", "acid spray", "lava", "dragon bite", "elbow drop", "throwing knives", "minigun", "blizzard",
  "wrecking ball", "monster truck", "bag of hammers", "angry goose", "frozen trout",
];
/** Words the microphone should expect. The service takes a hundred. */
export const LISTEN: readonly string[] = [...new Set([...FIGHT_WORDS.slice(0, 26), ...POWERS.slice(0, 4), ...BOOST_WORDS.slice(0, 10), ...BOT_WORDS])].slice(0, 100);
/** Once in a long while it says something that is no attack and pays for it, like everybody. */
export const SLIPS: readonly string[] = ["rabbit", "birthday cake", "homework", "fridge magnet"];

/** Hits soon after it is said: the answer to somebody who is counting down. */
const QUICK = ["uppercut", "thunder punch", "claw slash", "headbutt", "flying kick", "punch combo", "left hook", "ice punch", "sword slash", "roundhouse kick", "fireball", "lightning strike"];

/** The practice partner. It runs around, gets out of some attacks, sometimes with a parry, and thinks out loud at human speed. How well, see level.ts. */
export class Bot {
  private next: number;
  private t: Temper;
  private wander = Math.random() * 9;
  private reads = false;
  private seen: unknown = null;
  private reacts = 0;
  private parries = false;
  /** The marks on the floor it has looked at, and whether it understood them. */
  private marks = new WeakMap<object, { reads: boolean; after: number }>();
  /** Seconds until the hands try again, and how long they keep the trigger down. */
  private itch = 1;
  private burst = 0;
  /** What it does about the big attack that is counting down over the rival. */
  private plan: { word: string; how: "break" | "answer" | "wait" } | null = null;

  /** `calm` makes it speak less often: with five of them in one ring nobody could follow, and the words would run out. */
  constructor(readonly level: Level, private calm = 1) {
    this.t = temperOf(level, 0);
    this.next = calm > 1 ? 2.5 + Math.random() * 7 : 4;
  }
  get temper(): Readonly<Temper> {
    return this.t;
  }

  /** `lead` says how far it is ahead, -1 to 1. `rivals` are all it has to watch out for, `foe` included. */
  update(dt: number, me: Fighter, foe: Fighter, rivals: readonly Fighter[], active: boolean, lead: number, used: readonly string[], say: (word: string) => void, brawl: Brawl, mana: number, theirs = false, mayBig = false): void {
    // Copies fool it like anybody else.
    const { want, at } = me.runner, blind = has(me.ails, "blind"), prey = blind ? new Vector3(Math.sin(this.wander * 2) * 6, 0, Math.cos(this.wander * 1.7) * 6) : foe.boosts.guess.at;
    want.x = want.y = 0;
    want.up = false;
    const t = (this.t = temperOf(this.level, lead));
    if (!active) return brawl.pull(me, false);
    this.wander += dt;
    want.up = Math.sin(this.wander * 0.9) > -0.2;
    const gap = Math.hypot(at.x - prey.x, at.z - prey.z);
    const mood = Math.sin(this.wander * 0.55) + Math.sin(this.wander * 1.3) * 0.6;
    want.x = Math.abs(mood) > 0.35 ? Math.sign(mood) * 0.75 : 0;
    want.y = gap > 8 ? 0.9 : gap < 4.2 ? -0.8 : Math.sin(this.wander * 0.8) * 0.35;

    this.handle(dt, me, foe, gap, brawl);
    const threat = blind ? null : (foe.charging ?? rivals.find((r) => r.charging && r.foe === me)?.charging ?? null);
    if (threat?.id !== this.plan?.word) {
      const dice = Math.random();
      this.plan = threat && { word: threat.id, how: dice > t.minds ? "wait" : mayBig && mana >= MANA.big && dice < t.dares ? "answer" : "break" };
      if (this.plan && this.plan.how !== "wait") this.next = Math.min(this.next, 0.45 + Math.random() * 0.5);
    }
    // On fire: roll it out. Trapped in a domain: get to its owner.
    if (me.ails.some((a) => a === "burn" || a === "scorch") && Math.random() < dt * 1.4) me.runner.roll(Math.atan2(prey.x - at.x, prey.z - at.z), 1);
    if (theirs) want.y = gap > 1.6 ? 1 : 0.2;
    if (this.plan?.how === "break") {
      want.y = gap > 1.8 ? 1 : 0.2;
      this.itch = Math.min(this.itch, 0.25);
    } else if (me.charging) want.y = gap < 7 ? -1 : 0;

    this.escape(dt, me, rivals, prey);
    const attack = rivals.find((r) => r.act?.step && !r.act.live && r.act.target === me)?.act ?? null;
    if (attack !== this.seen) {
      this.seen = attack;
      this.reads = attack !== null && Math.random() < t.reads;
      this.reacts = 0.16 + Math.random() * 0.2;
      const { lands } = attack ? playOf(attack.word.recipe!) : { lands: undefined };
      this.parries = lands !== undefined && Math.random() < t.parries;
      // It aims for the right moment and is a little early or late, like anybody.
      if (this.parries) this.reacts = lands! - 0.12 + (Math.random() - 0.5) * 0.24;
    }
    if (attack && !this.reads) want.x *= 0.3;
    if (attack && this.reads && (this.reacts -= dt) < 0) {
      this.reads = false;
      if (this.parries) me.parry();
      else {
        want.x = Math.random() < 0.5 ? -1 : 1;
        me.runner.roll(Math.atan2(prey.x - at.x, prey.z - at.z), 1);
      }
    }

    // With something good in the hand it talks less.
    if (brawl.read(me).held) this.next += dt * 0.5;
    if (me.busy || (this.next -= dt) > 0) return;
    this.next = (t.talks[0] + Math.random() * (t.talks[1] - t.talks[0])) * this.calm;
    const plan = this.plan?.how, free = (w: string) => !findRepeat(ideaKey(w), used), cost = (w: string) => costOf(w) ?? 25;
    const huge = mayBig && mana >= MANA.big;
    const list = plan === "break" ? QUICK : theirs && huge ? DOMAINS : plan === "answer" ? [...POWERS, ...DOMAINS] : huge && Math.random() < t.dares ? POWERS : BOT_WORDS.filter((w) => cost(w) < MANA.big);
    const open = plan || huge || Math.random() > t.combos ? [] : openings(foe.ails).flatMap((c) => c.say).filter((w) => free(w) && cost(w) <= mana);
    const fresh = open.length ? open : list.filter((w) => free(w) && cost(w) <= mana);
    if (!plan && mana >= MANA.waste && Math.random() < 0.02) say(pick(SLIPS));
    else if (fresh.length) say(pick(fresh));
    else this.next = 0.6;
  }
  /** Red paint under the feet: out of it, over it, or a roll through it when it is too late to run. It misreads some of them. */
  private escape(dt: number, me: Fighter, rivals: readonly Fighter[], prey: Vector3): void {
    const { want, at } = me.runner;
    const near = rivals.flatMap((r) => r.act?.zones ?? []).filter((z) => z.left > 0 && inZone(z.zone, at, 0.5)).sort((a, b) => a.left - b.left)[0];
    if (!near) return;
    const { zone, left } = near, seen = this.marks.get(near) ?? { reads: Math.random() < this.t.marks, after: 0.2 + Math.random() * 0.22 };
    this.marks.set(near, seen);
    if (!seen.reads || (seen.after -= dt) > 0) return;
    if (zone.low) return void (left < 0.24 && me.runner.jump());
    let x = at.x - zone.x, z = at.z - zone.z;
    if (zone.way !== undefined) {
      const side = x * Math.cos(zone.way) - z * Math.sin(zone.way) < 0 ? -1 : 1;
      x = Math.cos(zone.way) * side;
      z = -Math.sin(zone.way) * side;
    }
    // Along the fence rather than into it.
    if ((at.x + x) ** 2 + (at.z + z) ** 2 > 190) [x, z] = [z, -x];
    const far = Math.max(0.01, Math.hypot(x, z)), yaw = Math.atan2(prey.x - at.x, prey.z - at.z);
    want.y = (x * Math.sin(yaw) + z * Math.cos(yaw)) / far;
    want.x = (z * Math.sin(yaw) - x * Math.cos(yaw)) / far;
    if (left < 0.2) me.runner.roll(yaw, 1);
  }

  /** Runs to what lies on the floor, swings when close, shoots in bursts, and comes down from above. */
  private handle(dt: number, me: Fighter, foe: Fighter, gap: number, brawl: Brawl): void {
    const { held, floor, dives } = brawl.read(me), { want, at } = me.runner, grip = held?.item.grip;
    this.itch -= dt;
    this.burst -= dt;
    if (floor) {
      // `want` counts from where the bot looks, and it always looks at the rival.
      const prey = foe.boosts.guess.at, yaw = Math.atan2(prey.x - at.x, prey.z - at.z), x = floor.x - at.x, z = floor.z - at.z, far = Math.max(0.01, Math.hypot(x, z));
      want.y = (x * Math.sin(yaw) + z * Math.cos(yaw)) / far;
      want.x = (z * Math.sin(yaw) - x * Math.cos(yaw)) / far;
    } else if (grip === "melee") want.y = gap > held!.item.reach * 0.8 ? 1 : 0;
    brawl.pull(me, false);
    if (dives && this.itch < 0 && gap < 9 && at.y > 0.9) {
      this.itch = 2.4 + Math.random() * 1.6;
      brawl.use(me, true);
    } else if (grip === "melee" || !grip) {
      if (this.itch > 0 || gap > (grip ? held!.item.reach : 1.8)) return;
      // Two or three cuts or punches, then a pause in which it is open.
      this.itch = Math.random() > this.t.goes - (grip ? 0.1 : 0) ? this.t.rests + Math.random() : (held?.item.pace ?? 0.3) + 0.18;
      brawl.pull(me, true);
    } else if (this.burst > 0) brawl.pull(me, true);
    else if (this.itch < 0) {
      this.burst = 0.12 + Math.random() * 0.5 * this.t.goes;
      this.itch = this.burst + this.t.rests * 0.65 + Math.random() * 0.9;
    }
  }
}
