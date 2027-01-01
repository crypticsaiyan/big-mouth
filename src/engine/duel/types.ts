import type { DuelHit } from "../../../shared/duel";
import type { Halt } from "../../../shared/halt";
import type { Level } from "../../../shared/level";
import type { Hype } from "../../../shared/hype";
import type { Tank } from "../../../shared/mana";
import type { Outfit } from "../../../shared/outfit";
import type { Boost } from "../../../shared/boosts";
import type { Ail } from "../../../shared/reasons";
import type { Realm } from "../../../shared/realm";
import type { Element, Recipe } from "../../../shared/recipe";
import type { ForgeSource } from "../state";

/** A word of the match, as the server tells it to both browsers. */
export interface Word {
  id: string;
  seat: number;
  round: number;
  key: string;
  shout: string;
  state: "forging" | "ready" | "refused";
  /** Why the AI refused it. */
  answer: Refusal | null;
  final: boolean;
  recipe: Recipe | null;
  worth: DuelHit | null;
  landed: number;
  /** Things to pick up: where it fell, who has it, and how many swings or shots are gone. */
  spot: number[] | null;
  holder: number | null;
  used: number;
  /** Server time at which it became a weapon. */
  readyAt: number | null;
  /** What became of it besides damage. */
  outcome: "taken" | "dodge" | "parry" | "broken" | null;
  /** Server time at which a big attack goes off. Null for everything else. */
  goesAt: number | null;
  /** It meets another big one halfway. */
  clash: boolean;
  /** Rumble: the seat it is meant for, and what became of it on each seat. Null in a match between two, where `landed` and `outcome` say it. */
  target: number | null;
  fates: Fate[] | null;
  source: ForgeSource;
  inventor: string;
  worldFirst: boolean;
}

/** What a word did to one seat of a rumble. */
export interface Fate {
  landed: number;
  outcome: "dodge" | "parry" | null;
}

/** Two big attacks that push against each other. Everything is by seat. See shared/struggle.ts. */
export interface Struggle {
  at: number;
  sides: { name: string; el: Element; world: number | null }[];
  start: number;
  why: string;
  force: number[];
  /** Set when it is over. -1 means nobody won. */
  won?: number;
  by?: number;
  hurts?: number;
}

export interface Score {
  seat: number;
  code: string;
  state: "waiting" | "live" | "final" | "over";
  bot: boolean;
  /** Six in one ring, see shared/rumble.ts. */
  rumble: boolean;
  /** Server time at which bots take the empty places of a rumble that still waits. */
  fillAt: number | null;
  /** The seat whose browser plays the bots. */
  keeper: number;
  /** Rumble: who was knocked out last. */
  last: number | null;
  /** Against a dummy that stands still. Nothing costs anything. */
  training: boolean;
  round: number;
  /** Server time at which this round starts, or at which the time for the last word began. */
  since: number;
  winner: number | null;
  lastWord: string | null;
  walkover: boolean;
  /** Called off, because the two browsers told two different fights. Nobody wins. */
  disputed: boolean;
  rematch: boolean;
  usedKeys: string[];
  players: { nickname: string; outfit: Outfit; hp: number; kos: number; /** Set for bots. */ level: Level | null; /** Rumble: 1 for the winner, null while standing. */ place: number | null; /** Rumble: who knocked them out. */ by: number | null; /** Rumble: closed the page, or left after their knockout. */ gone: boolean; /** See shared/mana.ts. */ mana: Tank; /** See shared/hype.ts. */ hype: Hype; /** Health lost while a big attack counts down. */ strain: number; /** See shared/reasons.ts and shared/realm.ts. */ ails: Ail[]; realm: Realm | null; boosts: { kind: Boost; until: number }[] }[];
  struggle: Struggle | null;
  /** Stopped time, and how much of it this round has had. See shared/halt.ts. */
  halt: Halt | null;
  idle: number;
}

export type Refusal = { status: "refused" | "nonsense" | "closed" } | { status: "dry"; name: string; need: number } | { status: "locked"; name: string; filled: number; spent: boolean };
export type Reply = { status: "said" | "offline" } | { status: "repeat"; original: string; mine: boolean } | Refusal;

/** The match on the other side of the wire. `as` is always the seat this browser speaks for: its own, or that of a bot it plays. */
export interface Line {
  /** Server clock in milliseconds, so everybody counts down together. */
  now(): number;
  /** The words as they were said, not cleaned: see shared/sense.ts. `spot` is where a thing would fall to the floor, `target` the seat it is meant for. */
  say(shout: string, as: number, target: number, spot: number[]): Promise<Reply>;
  /** Reaches for a thing on the floor. False when somebody else was faster. */
  take(word: string, as: number): Promise<boolean>;
  /** Swings and shots that arrived at `as`. `upto` is the number of the newest one. */
  hit(word: string, as: number, hits: number, upto: number, spot: number[]): Promise<void>;
  /** A bare hand of `by` arrived at `as`. */
  punch(step: number, as: number, by: number): Promise<void>;
  /** Rolled while burning. */
  putOut(as: number): void;
  /** How hard this side has pushed since the struggle began. */
  push(force: number, as: number): void;
  /** Skill of `as` against something in the hand of a rival. A parried weapon falls to `spot`. */
  slip(word: string, as: number, how: "dodge" | "parry", upto: number, spot: number[]): Promise<void>;
  /** How much of a word arrived at `as`, 0 to 1, and where a dropped weapon would fall. Settles once the new health is in `watch`. */
  land(word: string, as: number, share: number, spot: number[]): Promise<void>;
  /** My blows that clearly landed on `on`, in case their browser never says so. Words and things with how much of them, bare hands in health. */
  saw(on: number, casts: [string, number][], fists: number): void;
  /** Skill of `as` against a word of a rival, once per word. */
  outplay(word: string, as: number, how: "dodge" | "parry"): Promise<void>;
  /** Where a fighter of this browser is. `foe` is the seat it goes for. */
  move(as: number, foe: number, sample: number[]): void;
}
