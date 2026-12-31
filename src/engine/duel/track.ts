import { MathUtils, Vector3 } from "three";
import type { Runner } from "../actors/runner";
import { RING } from "./ring";

/** [time, x, y, z, vx, vz, heading, rolling, mouth, parrying, aim x, y, z, what it is on, then the newest deed of the hands if there is one, and last the breath] */
export type Sample = number[];
const round = (n: number) => Math.round(n * 100) / 100;

/** What the hands can do. The last two answer a blow of the other player: `word` is its seq then, `use` its kind. */
export const DEEDS = ["punch", "swing", "shot", "rocket", "dive", "parry", "dodge"] as const;
/** One use of the hands, small enough to repeat in every message until the next one, so a lost message loses nothing. */
export interface Deed {
  /** Counts up, so each is played once. */
  seq: number;
  kind: (typeof DEEDS)[number];
  /** Number of the word that became the thing, and which use of it this is. */
  word: number;
  use: number;
  at: Vector3;
  /** Whoever shoots decides whether it was aimed well. Whoever is shot at decides whether they were still there. */
  hit: boolean;
  /** Rumble: the seat that was shot, or whose blow is answered. In a match between two it is always the other one. */
  to?: number;
}
/** Where somebody points. `on` is 0 for the rival, 1 and up for a copy of them, -1 for nobody, AUTO when the camera does the aiming. */
export interface Aim {
  at: Vector3;
  on: number;
}
export const AUTO = 9;

/** In a rumble the last number of a deed is 0 for a miss, or one more than the seat it is for. */
export const sampleOf = (now: number, r: Runner, mouth: number, parrying: boolean, aim: Aim, deed: Deed | null, breath = 1): Sample =>
  [Math.round(now), round(r.at.x), round(r.at.y), round(r.at.z), round(r.vel.x), round(r.vel.z), round(r.heading), round(r.rolling), round(MathUtils.clamp(mouth, 0, 1)), parrying ? 1 : 0, ...aim.at.toArray().map(round), aim.on,
    ...(deed ? [deed.seq, DEEDS.indexOf(deed.kind), deed.word, deed.use, ...deed.at.toArray().map(round), deed.hit ? 1 + (deed.to ?? 0) : 0] : []), round(breath)];

/** Shows the other player a moment late, so there is always a next position to move toward and nothing jumps. */
export class Track {
  private samples: Sample[] = [];
  /** Smallest delay seen between their clock and ours. */
  private lag = Infinity;
  /** Are their arms up right now? */
  parrying = false;
  /** How much breath they have left, 0 to 1. */
  breath = 1;
  readonly aim: Aim = { at: new Vector3(), on: AUTO };
  /** Their hands did something. Told at the moment the picture gets there. */
  onDeed: (deed: Deed) => void = () => {};
  private newest = 0;
  private deeds: { time: number; deed: Deed }[] = [];
  /** Six in one ring: a deed says who it is for. */
  crowd = false;
  /** How far from the middle anybody can be. */
  ring = RING;
  /** Milliseconds behind the newest news. */
  delay = 110;

  /** Milliseconds since their newest sample was made. */
  silence(now: number): number {
    const last = this.samples.at(-1);
    return last ? now - last[0]! : Infinity;
  }

  push(s: Sample, now: number): void {
    if (![9, 10, 14, 15, 22, 23].includes(s.length) || !Number.isSafeInteger(s[0]) || Math.abs(now - s[0]!) > 3000) return;
    for (const n of s) if (!Number.isFinite(n)) return;
    // A high jump can start on cover and a launch can catch it in the air.
    if (Math.hypot(s[1]!, s[3]!) > this.ring + 1 || s[2]! < 0 || s[2]! > 14) return;
    // Knockback is separate from velocity. Heading can wind up over many turns.
    if (Math.hypot(s[4]!, s[5]!) > 16 || Math.abs(s[6]!) > 10000 || s[7]! < 0 || s[7]! > 0.44 || s[8]! < 0 || s[8]! > 1) return;
    // A miss can go another 2.3 rings past the hero.
    if (s.length >= 14 && (Math.hypot(s[10]!, s[11]!, s[12]!) > 6 * this.ring || !Number.isInteger(s[13]) || s[13]! < -1 || s[13]! > AUTO)) return;
    if (s.length >= 22 && (Math.hypot(s[18]!, s[19]!, s[20]!) > 6 * this.ring || !Number.isSafeInteger(s[16]))) return;
    const last = this.samples.at(-1);
    if (last && s[0]! <= last[0]!) return;
    this.lag = Math.min(this.lag + 0.5, now - s[0]!);
    this.samples.push(s);
    if (this.samples.length > 40) this.samples.shift();
    if (s.length === 15 || s.length === 23) this.breath = MathUtils.clamp(s.at(-1)!, 0, 1);
    const [seq, kind, word, use, x, y, z, hit] = s.slice(14);
    if (hit === undefined || !Number.isSafeInteger(seq) || seq! <= this.newest || !DEEDS[kind!] || !Number.isSafeInteger(use) || use! < 0) return;
    this.newest = seq!;
    this.deeds.push({ time: s[0]!, deed: { seq: seq!, kind: DEEDS[kind!]!, word: word!, use: use!, at: new Vector3(x, y, z), hit: this.crowd ? hit > 0 : hit === 1, ...(this.crowd && hit > 0 && { to: hit - 1 }) } });
  }

  /** Moves the runner to where the player was `delay` ago. Returns how wide the mouth is open. */
  play(runner: Runner, now: number, dt: number): number {
    const { samples } = this;
    if (!samples.length) return 0;
    const t = now - this.lag - this.delay;
    while (samples.length > 1 && samples[1]![0]! <= t) samples.shift();
    const a = samples[0]!, b = samples[1] ?? a;
    this.parrying = a[9] === 1;
    if (a.length > 13) {
      this.aim.at.lerp(new Vector3(a[10], a[11], a[12]), 1 - Math.exp(-dt * 25));
      this.aim.on = a[13]!;
    }
    const span = b[0]! - a[0]!;
    // Out of news: carry on in the same direction for a moment, then stop.
    const late = span ? 0 : Math.min(0.25, Math.max(0, (t - a[0]!) / 1000));
    // Nobody runs that fast: a teleport, or a change of places in the smoke. There is no way in between.
    const jump = Math.hypot(b[1]! - a[1]!, b[3]! - a[3]!) > Math.max(1.3, span * 0.022);
    const k = span ? MathUtils.clamp((t - a[0]!) / span, 0, jump ? 0 : 1) : 0;
    const mix = (i: number) => a[i]! + (b[i]! - a[i]!) * k;
    const turn = MathUtils.euclideanModulo(b[6]! - a[6]! + Math.PI, Math.PI * 2) - Math.PI;
    runner.ghost({ x: mix(1) + a[4]! * late, y: Math.max(0, mix(2)), z: mix(3) + a[5]! * late, vx: mix(4), vz: mix(5), heading: a[6]! + turn * k, rolling: b[7]! > a[7]! ? a[7]! : mix(7) }, dt);
    while (this.deeds.length && this.deeds[0]!.time <= t) this.onDeed(this.deeds.shift()!.deed);
    return mix(8);
  }
}
