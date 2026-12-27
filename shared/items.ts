import type { Recipe } from "./recipe";

/**
 * Things you can hold do not fly at the rival by themselves. "Katana" or "shotgun" falls into the ring, whoever gets
 * there first may pick it up, and from then on the hands do the work: aim, click, and mind how much is left in it.
 */
export type Grip = "melee" | "gun" | "rocket" | "wings";

export interface Item {
  grip: Grip;
  /** Swings before it breaks, or shots before it is empty. */
  uses: number;
  /** Health one of them costs the rival, before armor. */
  each: number;
  /** Seconds between two of them. */
  pace: number;
  /** How far it gets, in meters. For a rocket and a dive this is the size of the blast. */
  reach: number;
  /** Half the angle that still hits, in meters at the target. A shotgun is generous, a rifle is not. */
  wide: number;
  /** Swings slowly and hits like a truck. */
  heavy?: boolean;
}

/** Bare hands, always there: left, right, hook, and a kick that sends the rival flying. Every hit brings mana for the next word. */
export const FISTS = [
  { hurts: 2, pace: 0.3, lands: 0.11, push: 2, stun: 0.1 },
  { hurts: 2, pace: 0.3, lands: 0.11, push: 2, stun: 0.1 },
  { hurts: 3, pace: 0.38, lands: 0.14, push: 3, stun: 0.16 },
  { hurts: 5, pace: 0.75, lands: 0.24, push: 13, stun: 0.34 },
] as const;
export const FIST = { reach: 1.9, mana: 3, /** Longer than this between two blows and the series starts again. */ rest: 0.55 };

/** A fist as the rules see it. */
export const BARE: Recipe = { name: "Fists", base: "fist", atk: "swing", el: "none", mat: "flesh", size: 2, wt: 1, n: 1, ammo: "ball", tags: ["blunt"], line: "", parts: [] };

/** Shooting or striking down from the air pays, because whoever flies is easy to see. */
export const FROM_ABOVE = 1.3;
/** Meters from which feet pick something up. */
export const GRAB = 1.35;
/** An item nobody wants is swept away after this many seconds. */
export const LIES = 22;

const HEAVY = /\b(battle axe|axe|great ?sword|scythe|halberd|\w*hammer|mjolnir|mallet)s?$/i;
const BLADE = /\b(\w*swords?|katanas?|knife|knives|daggers?|machetes?|scythes?|sabers?|sabres?|light ?sabers?|axes?|excalibur|rapiers?|cutlass|bayonets?|blades?|spears?|tridents?|lances?|halberds?|pikes?|harpoons?|javelins?|\w*hammers?|mjolnir)$/i;
const GUN = /\b(\w*guns?|pistols?|rifles?|revolvers?|uzis?|ak ?47s?|glocks?|desert eagle|blasters?|turrets?|snipers?|awp|cannons?|bow|bow and arrows?|bow arrow|crossbows?|long ?bows?|shurikens?|(ninja|throwing) (stars?|knife|knives|daggers?|axes?)|kunais?|darts?|chakrams?)$/i;
const TUBE = /\b(launchers?|rpg|bazookas?)$/i;

/** What somebody can pick up and use, or null when the word is an attack by itself. `amount` is what the word is worth in one go. */
export function itemOf(r: Recipe, amount: number): Item | null {
  if (r.boost === "fly") return { grip: "wings", uses: 3, each: 10, pace: 1.1, reach: 2.5, wide: 0 };
  if (r.boost || (r.side && r.side !== "foe") || amount <= 0) return null;
  const { name, move, n } = r;
  // A thing can miss, be parried and be stolen, so all of it together is worth more than one sure hit.
  const gun = (uses: number, pace: number, reach = 30, wide = 0.12, worth = 1.8): Item => ({ grip: "gun", uses, each: (amount * worth) / uses, pace, reach, wide });
  if (TUBE.test(name)) return { grip: "rocket", uses: 2, each: amount * 0.8, pace: 1.1, reach: 2.6, wide: 0 };
  if (move && GUN.test(name)) {
    if (move === "bullets") return /shot ?gun/i.test(name) ? gun(4, 0.72, 9.5, 0.75, 2.2) : /mini|gatling|turret/i.test(name) ? gun(36, 0.065, 30, 0.3) : n <= 5 ? gun(8, 0.24) : gun(20, 0.095, 30, 0.2);
    if (move === "snipe") return gun(2, 1.15, 40, 0.1);
    if (move === "arrow") return gun(5, 0.6, 30, 0.15, 2);
    if (move === "knives") return gun(8, 0.22, 20, 0.2);
    if (move === "laser") return gun(14, 0.13, 30, 0.15);
    return null;
  }
  const held = move ? (["cut", "spear", "slam"].includes(move) && BLADE.test(name)) : r.atk === "swing";
  if (held) {
    const heavy = HEAVY.test(name) || (!move && r.wt >= 4), long = move === "spear";
    const uses = heavy ? 4 : long ? 5 : 6;
    return { grip: "melee", uses, each: (amount * 2.5) / uses, pace: heavy ? 0.66 : 0.4, reach: long ? 3.2 : heavy ? 2.7 : 2.4, wide: 0, ...(heavy && { heavy }) };
  }
  // The forge can build guns nobody has thought of: a toaster that spits bread.
  return !move && r.atk === "shoot" ? gun(Math.min(12, Math.max(6, r.n)), 0.2, 30, 0.35) : null;
}

/** Health that `hits` of an item cost. */
export const itemHurt = (item: Item, hits: number, power: number): number => item.each * hits * power;
