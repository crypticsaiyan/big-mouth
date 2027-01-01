import { BOOST } from "./boosts";
import { manaCost } from "./mana";
import { meaningOf } from "./scene";
import { BIG_FORCE, heft, isBig, statsFor, varietyStreak, type UsedWeapon } from "./power";
import type { Recipe } from "./recipe";
import { sideOf, type Side } from "./temper";

/** The rules of player against player. Server and browser both run this file, so they always agree. */
export const FULL = 100;
/** Knockouts that win the match. */
export const GOAL = 2;
/** Between "Round 2" on the screen and the first step. */
export const READY_MS = 3400;
/** How long the winner may think about the last word. */
export const LAST_WORD_MS = 12_000;
/** A player who has not been heard from for this long has left, even if nobody has missed them. */
export const GONE_MS = 40_000;
/** Signs of life while a match runs. Seldom, because the rivals hear each other all the time and say so when it gets quiet. */
export const BEAT_MS = 15_000;
/** Words come to the browsers in pages this small, because a page is read and sent again whenever something happens to a word on it. */
export const PAGE = 2;
/** After so much silence a rival asks the server where somebody is, and that browser has so long to answer. Together less than twelve seconds. */
export const QUIET_MS = 5000, ANSWER_MS = 6000;
/** A closed page says so. It gets this long to come back, because a reload looks the same. */
export const BACK_MS = 6000;
/** A rematch has no public invitation, so its code begins with a letter that no friend gets. */
export const REMATCH = "S";
/** How long a waiting player stays findable without a sign of life. */
export const WAITING_MS = 9_000;

/** Weapon budgets were made for bosses with thousands of health. Eleven to one brings them down to a person. */
const SCALE = 11;
/** Nobody falls from a single word, however good it is. A big one always hurts. */
const MOST = 36, BIG = { least: 34, most: 46 };

export interface DuelHit {
  side: Side;
  /** Health the rival loses if everything lands. */
  amount: number;
  /** Health the rival gets from a kind word. */
  feeds: number;
  /** Health the speaker loses to a word that turns around. */
  stings: number;
  /** Health the speaker gets back from a guard. */
  heals: number;
  /** Kinds of attack in a row that all differ, 1 to 5. */
  variety: number;
  stale: boolean;
  /** How long a boost lasts. */
  seconds?: number;
  /** Mana it takes to say it. */
  cost: number;
  /** Counts down before it goes off. */
  big: boolean;
  /** A word of the day is in it. */
  hot?: boolean;
}

/** Skill pays: the word after a perfect dodge hits this much harder, and a parry sends this part of the attack back. */
export const EDGE = 1.3;
export const RIPOSTE = 0.6;

/** A domain helps its owner and a stopped clock gives time. Neither takes any health. */
export const isQuiet = (r: Recipe): boolean => r.atk === "power" && meaningOf(r) !== "attack";

/** What one word is worth. `mine` are the speaker's own earlier words, oldest first. `power` is what rage and skill add. */
export function duelHit(recipe: Recipe, mine: readonly UsedWeapon[], power = 1): DuelHit {
  if (recipe.boost) {
    const { seconds, heals = 0 } = BOOST[recipe.boost];
    // The same trick again works half as well.
    const stale = mine.some((w) => w.recipe.boost === recipe.boost), k = stale ? 0.5 : 1;
    return { side: "boost", amount: 0, feeds: 0, stings: 0, heals: heals * k, variety: 1, stale, seconds: seconds * k, cost: manaCost(recipe), big: false };
  }
  const side = recipe.side ?? sideOf(recipe.name, recipe);
  const h = heft(recipe), stats = statsFor(recipe);
  const variety = varietyStreak(recipe, mine);
  const stale = mine.some((w) => w.recipe.base === recipe.base);
  const big = isBig(recipe), plain = (stats.damage / SCALE) * (stale ? 0.5 : 1) * (1 + 0.07 * (variety - 1));
  const amount = Math.round(big ? Math.min(BIG.most, Math.max(BIG.least, plain * BIG_FORCE)) : Math.min(MOST, Math.max(3, plain)));
  return {
    side, variety, stale, big, cost: manaCost(recipe),
    amount: side === "foe" && !isQuiet(recipe) ? Math.round(amount * power) : 0,
    feeds: side === "gift" ? Math.round(10 + 3 * h) : 0,
    stings: side === "self" ? Math.round(8 + 2 * h) : 0,
    heals: side === "foe" && recipe.atk === "guard" ? 16 : 0,
  };
}

/** Repeating a spent word costs this much. */
export const REPEAT_STING = 8;

/** Names for bots. They always say that they are one. */
export const BOT_NAMES = ["Bot Barry", "Bot Brenda", "Bot Gus", "Bot Mavis", "Bot Otis", "Bot Pearl", "Bot Rita", "Bot Stan"] as const;
