import { STARTER_BY_KEY } from "./armoryStarter";
import { boostRecipe } from "./boosts";
import { ideaKey } from "./idea";
import { STOP_INTRO_MS, STOP_MS } from "./halt";
import { itemOf } from "./items";
import { moveRecipe } from "./moves";
import { isBig, statsFor } from "./power";
import type { Recipe } from "./recipe";
import { meaningOf, soundsLikePower } from "./scene";
import { sideOf } from "./temper";

/**
 * Words cost mana, and it comes back slowly. Small attacks are cheap. A big one has to be unlocked first, see hype.ts,
 * eats half of the bar and counts down in front of everybody, so the other player has three seconds to break it, answer
 * it, or get ready to dodge.
 */
export const MANA = {
  full: 100,
  /** At the start of a round. */
  start: 40,
  /** Per second. One small word about every six seconds. */
  rate: 2.5,
  big: 45,
  boost: 20,
  guard: 15,
  /** A word that is no attack. See shared/sense.ts. */
  waste: 15,
  /** What an idea nobody knows yet needs at least. */
  least: 10,
  /** Reward for a parry or a perfect dodge. */
  skill: 15,
  /** Reward for breaking a big attack. */
  broke: 30,
};
/** From the announcement of a big attack until it goes off. */
export const COUNTDOWN_MS = 3000;
/** Health somebody has to lose during the countdown to lose the attack as well. */
export const BREAK = 10;
/** How long a domain takes to open. Nobody can move in the meantime. */
export const OPENING_MS = 2400;
/** How long the next countdown has to wait for this one. Two big attacks never go off on top of each other. */
export const lullOf = (r: Recipe): number => {
  const meaning = r.atk === "power" ? meaningOf(r) : "attack";
  return meaning === "domain" ? OPENING_MS : meaning === "stop" ? STOP_INTRO_MS + STOP_MS : 3000;
};
/** A big attack said this late into the other countdown moves both, so the two can meet. */
export const MEET_MS = 1300;

/** Depends on the word alone, so a player can learn it. In steps of five. */
export function manaCost(r: Recipe): number {
  if (r.boost) return MANA.boost;
  if ((r.side ?? sideOf(r.name, r)) !== "foe") return 0;
  if (isBig(r)) return MANA.big;
  if (r.atk === "guard") return MANA.guard;
  const worth = statsFor(r).damage / 11;
  return Math.min(25, Math.max(10, Math.round((worth * 0.8 + (itemOf(r, worth) ? 4 : 0)) / 5) * 5));
}

/** What a word will cost, before it is said. Null when the armory or the AI has to answer that. */
export function costOf(shout: string): number | null {
  const known = moveRecipe(shout) ?? boostRecipe(shout) ?? STARTER_BY_KEY.get(ideaKey(shout));
  return known ? manaCost(known) : soundsLikePower(shout) ? MANA.big : null;
}

/** Mana as it is stored: how much there was, and when. The rest is time, so nothing has to tick. */
export interface Tank {
  left: number;
  at: number;
}
/** `since` is when the round started. Before that nothing comes back. */
export const manaNow = (tank: Tank | undefined, since: number, now: number): number => {
  const { left, at } = tank ?? { left: MANA.start, at: since };
  return Math.min(MANA.full, left + (Math.max(0, now - Math.max(at, since)) / 1000) * MANA.rate);
};
export const pour = (tank: Tank | undefined, since: number, now: number, change: number): Tank => ({
  // A tank that is paused until later stays paused.
  left: Math.min(MANA.full, Math.max(0, manaNow(tank, since, now) + change)), at: Math.max(now, since, tank?.at ?? 0),
});
