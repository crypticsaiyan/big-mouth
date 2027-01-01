import type { Vector3 } from "three";
import type { Fighter } from "./fighter";

/** Seconds of news that may be missing. Whoever would still be hit after running on for that long was hit. */
export const AHEAD = 0.3;
/** Seconds that the other browser has to tell the same about a blow, or that it was parried. */
const SURE = 3;
/** Seconds between two reports. Nothing depends on them before the end of a match, and each one costs the server a look at the fight. */
export const TELL = 6;
/** One roll or one parry explains everything that lands within this many seconds. */
const EXCUSE = 0.45;
/** Blows from so many seconds before it as well, because news of it comes late. */
const LATE = 0.9;
/** So many of them in a row, and one more after this many seconds. */
const EXCUSES = { most: 5, every: 2.4 };
/** Without news from the other player for this long (in milliseconds) nobody knows where they are: a reload, or a bad line. */
const SILENT = 1200;
/** So many seconds of that are believed in one match. */
const ABSENCE = 25;

interface Sight {
  /** The word or thing. Null for a bare hand. */
  id: string | null;
  /** Tells the blows of one hand apart. */
  deed: number;
  /** Part of a word, number of uses, or health for a bare hand. */
  much: number;
  age: number;
}

/**
 * Remembers which of my blows clearly landed on the other player, and tells the server. That takes no health from anybody.
 * It is there for the case that the other browser never admits anything, see convex/witness.ts. When in doubt it stays silent.
 */
export class Witness {
  private sights: Sight[] = [];
  private since = 0;
  /** Rolls and parries that are still believable, and how long the last one explains things. */
  private left = EXCUSES.most;
  private covered = 0;
  private absent = 0;

  /** `silence` says for how many milliseconds nothing was heard from the other player. */
  constructor(private line: { saw(casts: [string, number][], fists: number): void }, private foe: Fighter, private silence: () => number) {}

  /** `lands` says whether a blow would hit somebody who stands there. */
  saw(id: string | null, much: number, lands: (at: Vector3) => boolean, deed = 0): void {
    const { runner } = this.foe;
    if (!lands(runner.at) || !lands(runner.at.clone().addScaledVector(runner.vel, AHEAD))) return;
    if (this.silence() > SILENT && this.absent < ABSENCE) return;
    if (this.evading && this.believes()) return;
    this.sights.push({ id, deed, much, age: 0 });
  }

  private get evading(): boolean {
    const { runner, parrying } = this.foe;
    return runner.untouchable || runner.rolling > 0 || parrying > 0;
  }
  /** Nobody rolls or parries without a break, whatever the other browser says. */
  private believes(): boolean {
    if (this.covered > 0) return true;
    if (this.left < 1) return false;
    this.left--;
    this.covered = EXCUSE;
    return true;
  }

  /** A blow that waited its turn went out under a new number. Their answer will name that one. */
  renumber(from: number, to: number): void {
    for (const s of this.sights) if (s.deed === from) s.deed = to;
  }

  /** The other player answered this blow with a roll or a parry. */
  excuse(deed: number): void {
    if (this.sights.some((s) => s.deed === deed) && !this.believes()) return;
    this.sights = this.sights.filter((s) => s.deed !== deed);
  }

  /** The round is over. What was still on its way counts for nobody. */
  clear(): void {
    this.sights = [];
    this.since = 0;
  }

  update(dt: number): void {
    if (this.silence() > SILENT) this.absent += dt;
    this.covered = Math.max(0, this.covered - dt);
    this.left = Math.min(EXCUSES.most, this.left + dt / EXCUSES.every);
    for (const s of this.sights) s.age += dt;
    // Their roll or their arms reach this screen late.
    if (this.evading && this.sights.some((s) => s.age < LATE) && this.believes()) this.sights = this.sights.filter((s) => s.age >= LATE);
    if ((this.since += dt) < TELL) return;
    const sure = this.sights.filter((s) => s.age >= SURE);
    if (!sure.length) return;
    this.sights = this.sights.filter((s) => s.age < SURE);
    this.since = 0;
    const casts = new Map<string, number>();
    let fists = 0;
    for (const { id, much } of sure) {
      if (id === null) fists += much;
      else if (casts.has(id) || casts.size < 16) casts.set(id, (casts.get(id) ?? 0) + much);
    }
    this.line.saw([...casts], fists);
  }
}
