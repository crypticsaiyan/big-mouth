import { boostRecipe } from "./boosts";
import { cleanShout, isSameIdea } from "./idea";
import { moveRecipe } from "./moves";

/** Players ask for moves of their own, others vote, and the most wanted ones get built by hand. */

/** What a match must have been before its players may vote: long enough, and with words of their own in it. */
export const REAL_MATCH = { ms: 40_000, words: 4 } as const;
/** Different players behind one connection who may vote for the same move. A family is fine, a script is not. */
export const PER_NETWORK = 3;
export const VOTES_A_DAY = 3;

/** The code already knows this one, with its own body language and effects. */
export const hasOwnMove = (said: string): boolean => moveRecipe(cleanShout(said)) !== null || boostRecipe(cleanShout(said)) !== null;

/** The same request: same words in any order, or one typo apart. "Dragon" and "ice dragon" are two requests. */
export const sameRequest = (a: string, b: string): boolean => isSameIdea(a, b) && isSameIdea(b, a);

/**
 * The part of an address that belongs to one connection. A home owns a whole block of IPv6 addresses and could use a
 * fresh one for every vote, so only the first 56 bits count.
 */
export function networkOf(ip: string): string {
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (v4) return v4[1]!;
  const [head = "", tail] = ip.toLowerCase().split("%")[0]!.split("::");
  const left = head.split(":").filter(Boolean), right = (tail ?? "").split(":").filter(Boolean);
  const groups = [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right].map((g) => g.padStart(4, "0"));
  return `${groups.slice(0, 3).join(":")}:${(groups[3] ?? "").slice(0, 2)}`;
}
