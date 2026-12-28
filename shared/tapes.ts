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

/**
 * One fight as a note for the memory. Written like somebody talks, because that is what the memory understands best. A
 * fighter who gets up again after a knockout files the same fight twice, so the tape has a number.
 */
export const noteOf = (rival: string, won: boolean, attacks: readonly string[], tape: string): string =>
  `user: I fought ${rival} and ${won ? "won" : "lost"}. My attacks: ${attacks.join(", ")}. Tape ${tape.toLowerCase().replace(/[^a-z0-9]/g, "")}.`;

/** Counts in how many remembered fights each attack came up. */
export function readTapes(notes: readonly string[]): Tapes {
  const fights = new Map<string, Set<string>>(), times = new Map<string, number>();
  for (const [, list = "", tape = `old ${fights.size}`] of notes.flatMap((n) => [...n.matchAll(/My attacks: ([a-z0-9 ,]+)\.(?: Tape ([a-z0-9]+)\.)?/g)])) {
    const known = fights.get(tape) ?? new Set();
    fights.set(tape, known);
    for (const key of list.split(",").map(ideaKey)) if (key.length > 1) known.add(key);
  }
  for (const key of [...fights.values()].flatMap((keys) => [...keys])) times.set(key, (times.get(key) ?? 0) + 1);
  return { fights: fights.size, favorites: [...times].sort((a, b) => b[1] - a[1]).slice(0, FAVORITES).map(([key]) => key) };
}

export const tapesLine = ({ fights, favorites }: Tapes): string => `I watched ${fights === 1 ? "one of your fights" : `${fights} of your fights`}. ${titleOf(favorites[0] ?? "")}? I trained for that.`;
