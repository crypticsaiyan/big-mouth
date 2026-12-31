import type { Recipe } from "./recipe";
import { meaningOf } from "./scene";

/**
 * A domain is a place with its own law, and the law is on the side of whoever opened it. It stays once it is
 * open, and it hurts nobody by itself: it makes its owner stronger. The rival can hurt the owner until it falls apart,
 * or open a domain of their own and fight for the place.
 */
export const REALM = {
  /** Once it has opened. */
  seconds: 14,
  /** Words of the owner hit this much harder and cost this part of their mana. */
  deals: 1.35,
  cost: 0.5,
  /** What reaches the owner. */
  takes: 0.75,
  /** The rival walks through somebody else's thoughts. */
  pace: 0.8,
  /** Health the owner has to lose inside before it breaks, and what that is worth. */
  breaks: 22,
  mana: 25,
};

export interface Law {
  name: string;
  tells: string;
  /** On top of the rules above. */
  deals?: number;
  cost?: number;
  pace?: number;
  /** Multiplies what bare hands do. */
  fists?: number;
  /** Per second. */
  heals?: number;
  /** Multiplies what the words of the rival cost. */
  tax?: number;
  /** What it does against a boss instead, where nothing gives health back. */
  solo?: { tells: string; takes: number };
}
/** One law for each painted world, in the order of WORLDS in src/engine/fx/sheets.ts. */
export const LAWS: readonly Law[] = [
  { name: "Law of the blade", tells: "Everything you say hits even harder.", deals: 1.5 },
  { name: "Law of fire", tells: "Your bare hands burn and hit three times as hard.", fists: 3 },
  { name: "Law of the deep", tells: "The rival wades through water.", pace: 0.5 },
  { name: "Law of the endless", tells: "Your words cost almost nothing.", cost: 0.25 },
  { name: "Law of silence", tells: "The place heals its owner.", heals: 1, solo: { tells: "What reaches you does half.", takes: 0.5 } },
  { name: "Law of fear", tells: "The rival pays half again as much for each word.", tax: 1.5 },
];

export const isDomain = (r: Recipe): boolean => r.atk === "power" && meaningOf(r) === "domain";

/** Which world a domain shows, from the element and the words. */
export function worldOf(r: Pick<Recipe, "name" | "el">): number {
  if (/heaven|holy|light|angel|silence/i.test(r.name)) return 4;
  if (/infinit|limitless|endless|void|matrix|cyber|glitch/i.test(r.name)) return 3;
  if (/nightmare|dream|eye|fear|shadow|mind/i.test(r.name)) return 5;
  return { fire: 1, poison: 1, water: 2, wind: 2, sticky: 2, ice: 2, electric: 3, sound: 3, light: 4, none: 0, dark: 0, magic: 0 }[r.el];
}

/** A domain that stands, or will as soon as its scene has played. */
export interface Realm {
  world: number;
  name: string;
  from: number;
  until: number;
  /** Health its owner has lost inside. */
  hurt: number;
}
export const stands = <T extends Realm>(realm: T | null | undefined, now: number): realm is T => !!realm && now >= realm.from && now < realm.until;

/** What a domain does for the bare hands of its owner. */
export const knuckles = (realm: Realm | null | undefined, now: number): number => (stands(realm, now) ? (LAWS[realm.world]!.fists ?? 1) : 1);

/** What a word costs somebody, inside their own domain, inside that of the rival, or outside. */
export function priceIn(cost: number, mine: Realm | null | undefined, theirs: Realm | null | undefined, now: number): number {
  return Math.min(100, Math.round(cost * rateIn(mine, theirs, now)));
}
export function rateIn(mine: Realm | null | undefined, theirs: Realm | null | undefined, now: number): number {
  const own = stands(mine, now) ? (LAWS[mine.world]!.cost ?? REALM.cost) : 1, tax = stands(theirs, now) ? (LAWS[theirs.world]!.tax ?? 1) : 1;
  return own * tax;
}
