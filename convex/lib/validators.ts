import { v, type VLiteral } from "convex/values";
import { BOOSTS } from "../../shared/boosts";
import { LEVELS } from "../../shared/level";
import { MOVES } from "../../shared/moves";
import { EFFECTS } from "../../shared/scene";
import { REASONS } from "../../shared/reasons";
import { BACKS, HATS, SETS } from "../../shared/outfit";
import { SIDES } from "../../shared/temper";
import { ATTACKS, ELEMENTS, MATERIALS, SHAPES, TAGS } from "../../shared/recipe";

/** One validator from the same word lists the engine and the AI prompt use, so the three can never drift apart. */
const oneOf = <T extends string>(list: readonly T[]) => v.union(...list.map((word) => v.literal(word))) as unknown as VLiteral<T>;

export const levelValidator = oneOf(LEVELS);
export const recipeValidator = v.object({
  name: v.string(),
  base: v.string(),
  atk: oneOf(ATTACKS),
  el: oneOf(ELEMENTS),
  mat: oneOf(MATERIALS),
  size: v.number(),
  wt: v.number(),
  n: v.number(),
  ammo: oneOf(SHAPES),
  tags: v.array(oneOf(TAGS)),
  line: v.string(),
  side: v.optional(oneOf(SIDES)),
  scene: v.optional(v.array(v.object({ fx: oneOf(EFFECTS), color: v.string(), size: v.number(), n: v.number() }))),
  move: v.optional(oneOf(MOVES)),
  boost: v.optional(oneOf(BOOSTS)),
  parts: v.array(
    v.object({ shape: oneOf(SHAPES), at: v.array(v.number()), size: v.array(v.number()), rot: v.array(v.number()), color: v.string() }),
  ),
});

/** What a word is worth in a match. See shared/duel.ts. */
export const worthValidator = v.object({
  side: oneOf(SIDES),
  amount: v.number(),
  feeds: v.number(),
  stings: v.number(),
  heals: v.number(),
  variety: v.number(),
  stale: v.boolean(),
  seconds: v.optional(v.number()),
  cost: v.optional(v.number()),
  big: v.optional(v.boolean()),
  hot: v.optional(v.boolean()),
});
/** See shared/hotWords.ts and shared/tapes.ts. */
export const hotWordValidator = v.object({ word: v.string(), attack: v.string(), headline: v.string(), url: v.string() });
export const tapesValidator = v.object({ fights: v.number(), favorites: v.array(v.string()) });
/** Mana as it was at one moment, and a big attack that is counting down. See shared/mana.ts. */
export const tankValidator = v.object({ left: v.number(), at: v.number() });
export const chargeValidator = v.object({
  cast: v.id("casts"),
  at: v.number(),
  hurt: v.number(),
  scene: v.optional(v.boolean()),
  /** The next countdown waits this long after it. */
  lull: v.optional(v.number()),
});
/** How much the crowd wants a big attack from somebody, and how many they had. See shared/hype.ts. */
export const hypeValidator = v.object({ points: v.number(), used: v.number() });
/** Stopped time, and who still moves in it. See shared/halt.ts. */
export const haltValidator = v.object({ by: v.number(), cast: v.id("casts"), from: v.number(), until: v.number() });
export const boostValidator = v.object({ kind: oneOf(BOOSTS), until: v.number() });

/** What an attack left on somebody. See shared/reasons.ts. */
export const ailValidator = v.object({
  kind: oneOf(REASONS),
  until: v.number(),
  /** A roll has already shortened it. */
  doused: v.optional(v.boolean()),
});
/** A domain somebody opened. See shared/realm.ts. */
export const realmValidator = v.object({
  cast: v.id("casts"),
  world: v.number(),
  name: v.string(),
  from: v.number(),
  until: v.number(),
  hurt: v.number(),
});
/** Two big attacks that push against each other, by seat. `won` is set when it is over, -1 for nobody. See shared/struggle.ts. */
const sideValidator = v.object({
  cast: v.id("casts"),
  name: v.string(),
  el: oneOf(ELEMENTS),
  amount: v.number(),
  world: v.union(v.null(), v.number()),
});
export const struggleValidator = v.object({
  at: v.number(),
  sides: v.array(sideValidator),
  start: v.number(),
  why: v.string(),
  force: v.array(v.number()),
  won: v.optional(v.number()),
  by: v.optional(v.number()),
  hurts: v.optional(v.number()),
});

/** One word in a diary: its key, core noun and kind of attack, and whether it was made to hurt. See lib/diary.ts. */
/** Why a word that the AI had to look at came to nothing. The same shape as `Reply` in src/engine/duel/types.ts. */
export const refusalValidator = v.union(
  v.object({ status: v.union(v.literal("refused"), v.literal("nonsense"), v.literal("closed")) }),
  v.object({ status: v.literal("dry"), name: v.string(), need: v.number() }),
  v.object({ status: v.literal("locked"), name: v.string(), filled: v.number(), spent: v.boolean() }),
);
export const noteValidator = v.object({ key: v.string(), base: v.string(), atk: oneOf(ATTACKS), boost: v.optional(oneOf(BOOSTS)), hurts: v.boolean(), at: v.number() });
/** One word against a boss. */
export const blowValidator = v.object({ key: v.string(), base: v.string(), atk: oneOf(ATTACKS), damage: v.number() });

/** Clothes are words from a list and never free text, so nobody can write on their fighter. */
export const outfitValidator = v.object({
  head: oneOf(SETS),
  top: oneOf(SETS),
  legs: oneOf(SETS),
  hat: oneOf(HATS),
  back: oneOf(BACKS),
  tone: v.number(),
  headDye: v.number(),
  topDye: v.number(),
  legsDye: v.number(),
});

export const bossValidator = v.union(v.literal("rustalot"), v.literal("soup"), v.literal("champion"));
export const sourceValidator = v.union(v.literal("starter"), v.literal("armory"), v.literal("forged"), v.literal("word"));
