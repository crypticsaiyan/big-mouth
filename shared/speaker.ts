import type { BossId } from "./bosses";
import { describe, type Outfit } from "./outfit";

/** Whoever has to face the reporters: a boss from the solo show, or the player who lost a match. */
export interface Speaker {
  id: BossId | "player";
  name: string;
  persona: string;
}

/** Everybody loses in their own way. */
const SORE_LOSERS = [
  "a dramatic sore loser who blames the internet connection, the floor and the weather",
  "a sore loser who keeps insisting that they let the other one win",
  "an overconfident sore loser who already has a lawyer on the phone",
  "a sore loser who says they were distracted, tired and also hungry",
  "a sore loser close to tears who still claims to be the moral winner",
  "a sore loser who wants to speak to the manager of the arena",
] as const;

/** The same name always gives the same number, so a player keeps their voice and their temper. */
export const pickBy = (name: string, size: number): number => [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % size;

export function soreLoser(nickname: string, outfit: Outfit): Speaker {
  const worn = describe(outfit);
  return { id: "player", name: nickname, persona: `${SORE_LOSERS[pickBy(nickname, SORE_LOSERS.length)]!}${worn && `, dressed in ${worn}`}` };
}
