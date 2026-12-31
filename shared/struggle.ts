import type { Element } from "./recipe";

/**
 * Two big attacks at the same moment do not add up numbers, they push against each other, and the players push with
 * them: hammering keys, or screaming into the microphone. This is a game about being loud, after all.
 */
export const STRUGGLE = {
  /** How long it lasts at most. */
  ms: 5000,
  /** For news that is still on its way when the time is over. */
  late: 450,
  /** So far ahead means it is over at once. */
  gap: 26,
  /** Pushes per second that count. A fast hand gets there, so a program gains next to nothing on it. */
  most: 10,
  /** What a scream at full volume is worth per second. */
  voice: 9,
  /** A head start for the stronger attack per point of damage, and for the element that beats the other. */
  weight: 0.35,
  element: 6,
  /** How strong a domain or a stopped clock is in a struggle. They hurt nobody, so their damage says nothing. */
  quiet: 38,
  /** Both lose this much health when nobody wins. */
  tie: 8,
};

/** How far somebody can have pushed after so many milliseconds. */
export const mostPushes = (ms: number): number => Math.max(0, (Math.min(ms, STRUGGLE.ms) / 1000) * STRUGGLE.most + 3);

/** What beats what, and why. */
const BEATS: readonly [Element, Element, string][] = [
  ["water", "fire", "Water puts out fire"], ["fire", "ice", "Fire melts ice"], ["electric", "water", "Water carries lightning"], ["ice", "wind", "Cold stops the wind"], ["wind", "poison", "Wind blows poison away"],
  ["poison", "light", "Poison dims the light"], ["light", "dark", "Light ends the dark"], ["dark", "magic", "The dark swallows magic"], ["magic", "electric", "Magic bends lightning"], ["sound", "sticky", "Sound shakes glue loose"],
  ["fire", "sticky", "Fire melts glue"], ["ice", "water", "Ice freezes water"], ["sticky", "wind", "Glue does not blow away"],
];
/** 1 when `a` beats `b`, -1 the other way around, 0 when neither does. */
export function matchup(a: Element, b: Element): { edge: number; why: string } {
  for (const [winner, loser, why] of BEATS) {
    if (winner === a && loser === b) return { edge: 1, why };
    if (winner === b && loser === a) return { edge: -1, why };
  }
  return { edge: 0, why: "" };
}

export interface Side {
  amount: number;
  el: Element;
}
/** How far ahead seat 0 starts. */
export const headStart = (a: Side, b: Side): number => Math.round((a.amount - b.amount) * STRUGGLE.weight + matchup(a.el, b.el).edge * STRUGGLE.element);

/** How far ahead seat 0 is. */
export const lead = (start: number, force: readonly number[]): number => start + force[0]! - force[1]!;
/** The seat that wins, or null when it is too close to call. */
export const winnerOf = (by: number): number | null => (Math.abs(by) < 1.5 ? null : by > 0 ? 0 : 1);
/** The clearer the win, the more of the attack gets through. */
export const breakthrough = (amount: number, by: number): number => Math.round(amount * (0.6 + 0.6 * Math.min(1, Math.abs(by) / STRUGGLE.gap)));
