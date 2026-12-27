import { ideaKey, titleOf } from "./idea";

/** What a boss knows about somebody from earlier visits. See convex/tapes.ts. */
export interface Tapes {
  fights: number;
  /** Idea keys, the most used first. */
  favorites: string[];
}

/** A favorite attack does this much of its damage to a boss who has trained for it. */
export const GUARD = 0.6;
const FAVORITES = 3;

/** One fight as a note for the memory. Written like somebody talks, because that is what the memory understands best. */
export const noteOf = (rival: string, won: boolean, attacks: readonly string[]): string => `user: I fought ${rival} and ${won ? "won" : "lost"}. My attacks: ${attacks.join(", ")}.`;

/** Counts in how many remembered fights each attack came up. */
export function readTapes(notes: readonly string[]): Tapes {
  const times = new Map<string, number>();
  let fights = 0;
  for (const [, list = ""] of notes.flatMap((n) => [...n.matchAll(/My attacks: ([a-z0-9 ,]+)\./g)])) {
    fights++;
    for (const key of new Set(list.split(",").map(ideaKey))) if (key.length > 1) times.set(key, (times.get(key) ?? 0) + 1);
  }
  return { fights, favorites: [...times].sort((a, b) => b[1] - a[1]).slice(0, FAVORITES).map(([key]) => key) };
}

export const tapesLine = ({ fights, favorites }: Tapes): string => `I watched ${fights === 1 ? "your last fight" : `your last ${fights} fights`}. ${titleOf(favorites[0] ?? "")}? I trained for that.`;
