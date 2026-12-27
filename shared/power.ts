import type { BossSpec } from "./bosses";
import { HOT } from "./hotWords";
import { itemOf } from "./items";
import type { Attack, Recipe, Tag } from "./recipe";
import { meaningOf } from "./scene";
import { GUARD } from "./tapes";
import { sideOf, type Side } from "./temper";

/**
 * Every weapon gets the same budget. Heavy things hit hard but take ages to arrive, light things are quick and weak,
 * and a nuke also hurts the person holding it. The AI never sees or sets any of these numbers.
 */
export interface Stats {
  damage: number;
  /** Seconds between the weapon being ready and it leaving your mouth. */
  windup: number;
  /** Health the player loses for using it. */
  recoil: number;
  /** Health the player gets back. */
  heal: number;
  /** Seconds of protection from the next boss hit. */
  shield: number;
}

const DAMAGE: Record<Attack, number> = {
  swing: 1.12, throw: 1, shoot: 0.98, drop: 1.16, beam: 1.02, swarm: 0.96, bomb: 1.24, trap: 1.2, charge: 1.14, guard: 0.42, power: 1.28,
};
const DELAY: Record<Attack, number> = {
  swing: 0, throw: 0, shoot: 0.05, drop: 0.2, beam: 0.15, swarm: 0.05, bomb: 0.15, trap: 0.1, charge: 0.15, guard: 0, power: 0.1,
};

export function heft(recipe: Pick<Recipe, "size" | "wt">): number {
  return (recipe.size + recipe.wt) / 2;
}

export function statsFor(recipe: Recipe): Stats {
  const h = heft(recipe);
  const guard = recipe.atk === "guard";
  return {
    damage: Math.round((72 + 30 * Math.pow(h, 1.28)) * DAMAGE[recipe.atk]),
    windup: Number((0.12 + 0.1 * Math.pow(h, 1.6) + DELAY[recipe.atk]).toFixed(2)),
    recoil: recipe.atk === "bomb" && h >= 3.5 ? Math.round((h - 2.5) * 9) : 0,
    heal: guard ? 24 : 0,
    shield: guard ? 6 : 0,
  };
}

/** Words that promise the end of the world, however small the AI builds them. */
const DOOM = /\b(nukes?|nuclear|warheads?|supernova|apocalypse|armageddon|icbm)\b/i;
/** Big attacks hit this much harder than their weight says, because everybody can see them coming. */
export const BIG_FORCE = 1.6;

/** Is this one of the attacks that need a countdown? Scenes, falling pianos, meteors. Fists and things to hold never are. */
export function isBig(r: Recipe): boolean {
  if (r.boost || (r.side ?? sideOf(r.name, r)) !== "foe" || r.atk === "swing" || r.atk === "guard") return false;
  return r.atk === "power" || ((r.size + r.wt >= 8 || DOOM.test(r.name)) && !itemOf(r, 20));
}

export type Verdict = "weak" | "resist" | "stale" | "fresh" | "plain" | "gift" | "backfire" | "boost";

export interface Outcome {
  /** Damage to the boss. Zero when the word was no attack. */
  amount: number;
  side: Side;
  /** Health the boss gains from a gift. */
  feeds: number;
  /** Health the player loses to a word that backfires. */
  stings: number;
  multiplier: number;
  verdict: Verdict;
  /** The tag that decided it, for the boss to complain about. */
  because: Tag | null;
  /** How many different kinds of attack in a row, 1 to 5. */
  variety: number;
}

export interface UsedWeapon {
  key: string;
  name: string;
  recipe: Recipe;
}

/** Consecutive weapons, newest first, that each differ from the one before in both attack type and element. */
export function varietyStreak(recipe: Recipe, history: readonly UsedWeapon[]): number {
  let streak = 1;
  let current = recipe;
  for (let i = history.length - 1; i >= 0 && streak < 5; i--) {
    const previous = history[i]!.recipe;
    if (previous.atk === current.atk || previous.base === current.base) break;
    streak++;
    current = previous;
  }
  return streak;
}

/** `hot` when a word of the day is in it, `guarded` when the boss has trained for it. */
export function resolveHit(recipe: Recipe, boss: BossSpec, history: readonly UsedWeapon[], { hot = false, guarded = false } = {}): Outcome {
  const stats = statsFor(recipe);
  const tags: Tag[] = [...recipe.tags];
  const fromElement: Partial<Record<Recipe["el"], Tag>> = {
    fire: "fire", ice: "cold", water: "water", electric: "electric", poison: "poison", sticky: "sticky", wind: "wind", sound: "sound", light: "light", dark: "dark",
  };
  const extra = fromElement[recipe.el];
  if (extra && !tags.includes(extra)) tags.push(extra);

  let best = 1;
  let worst = 1;
  let bestTag: Tag | null = null;
  let worstTag: Tag | null = null;
  for (const tag of tags) {
    const weak = boss.weak[tag];
    if (weak && weak > best) {
      best = weak;
      bestTag = tag;
    }
    const resist = boss.resist[tag];
    if (resist && resist < worst) {
      worst = resist;
      worstTag = tag;
    }
  }
  if (recipe.boost) return { amount: 0, side: "boost", multiplier: 0, verdict: "boost", because: null, variety: 1, feeds: 0, stings: 0 };
  // Not an attack? Then it works for the boss, unless this boss happens to be weak to exactly that.
  const side = bestTag ? "foe" : (recipe.side ?? sideOf(recipe.name, recipe));
  if (side !== "foe") {
    const h = heft(recipe);
    return {
      amount: 0, side, multiplier: 0, verdict: side === "gift" ? "gift" : "backfire", because: null, variety: 1,
      feeds: side === "gift" ? Math.round(150 + 45 * h) : 0,
      stings: side === "self" ? Math.round(12 + 3 * h) : 0,
    };
  }
  if (boss.studiesYou) {
    const sameKind = history.filter((h) => h.recipe.atk === recipe.atk).length;
    if (sameKind === 0) best = Math.max(best, 1.8);
    else if (sameKind >= 3) worst = Math.min(worst, 0.5);
  }

  // A weakness beats a resistance: a magnetic sword still sticks to the armor.
  const matchup = best > 1 ? best : worst;
  const stale = history.some((h) => h.recipe.base === recipe.base);
  const variety = varietyStreak(recipe, history);
  const multiplier = matchup * (stale ? 0.5 : 1) * (1 + 0.1 * (variety - 1)) * (hot ? HOT.boss : 1) * (guarded ? GUARD : 1);
  const verdict: Verdict = stale ? "stale" : guarded ? "resist" : best > 1 ? "weak" : worst < 1 ? "resist" : variety >= 3 ? "fresh" : "plain";
  return {
    // A domain and a stopped clock help the speaker. They hurt nobody.
    amount: recipe.atk === "power" && meaningOf(recipe) !== "attack" ? 0 : Math.max(1, Math.round(stats.damage * multiplier * (isBig(recipe) ? BIG_FORCE : 1))),
    side,
    feeds: 0,
    stings: 0,
    multiplier,
    verdict,
    because: guarded ? null : best > 1 ? bestTag : worstTag,
    variety,
  };
}
