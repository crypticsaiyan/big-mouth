import type { DuelHit } from "../../../shared/duel";
import type { Halt } from "../../../shared/halt";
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
  source: ForgeSource;
  inventor: string;
  worldFirst: boolean;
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
  players: { nickname: string; outfit: Outfit; hp: number; kos: number; /** See shared/mana.ts. */ mana: Tank; /** See shared/hype.ts. */ hype: Hype; /** Health lost while a big attack counts down. */ strain: number; /** See shared/reasons.ts and shared/realm.ts. */ ails: Ail[]; realm: Realm | null; boosts: { kind: Boost; until: number }[] }[];
  struggle: Struggle | null;
  /** Stopped time, and how much of it this round has had. See shared/halt.ts. */
  halt: Halt | null;
  idle: number;
}

export type Reply = { status: "said" | "refused" | "nonsense" | "closed" | "offline" } | { status: "repeat"; original: string; mine: boolean } | { status: "dry"; name: string; need: number } | { status: "locked"; name: string; filled: number; spent: boolean };

/** The match on the other side of the wire. */
export interface Line {
  /** Server clock in milliseconds, so both players count down together. */
  now(): number;
  /** The words as they were said, not cleaned: see shared/sense.ts. `spot` is where a thing would fall to the floor. */
  say(shout: string, bot: boolean, spot: number[]): Promise<Reply>;
  /** Reaches for a thing on the floor. False when somebody else was faster. */
  take(word: string, bot: boolean): Promise<boolean>;
  /** Swings and shots of the rival that arrived. `upto` is the number of the newest one. */
  hit(word: string, hits: number, upto: number, spot: number[]): Promise<void>;
  /** A bare hand arrived. `bot` when it was the bot who got hit. */
  punch(step: number, bot: boolean): Promise<void>;
  /** Rolled while burning. */
  putOut(bot: boolean): void;
  /** How hard this side has pushed since the struggle began. */
  push(force: number, bot: boolean): void;
  /** Skill against something in the hand of the rival. A parried weapon falls to `spot`. */
  slip(word: string, how: "dodge" | "parry", upto: number, spot: number[]): Promise<void>;
  /** How much of a word arrived, 0 to 1, and where a dropped weapon would fall. Only for the fighter this browser controls. Settles once the new health is in `watch`. */
  land(word: string, share: number, spot: number[]): Promise<void>;
  /** My blows that clearly landed on the rival, in case their browser never says so. Words and things with how much of them, bare hands in health. */
  saw(casts: [string, number][], fists: number): void;
  /** Skill against a word of the rival, once per word. */
  outplay(word: string, how: "dodge" | "parry"): Promise<void>;
  move(sample: number[]): void;
}
