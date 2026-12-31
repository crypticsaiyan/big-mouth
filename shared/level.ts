/** How good a bot is. Its rules, health and damage are those of people. See src/engine/duel/level.ts for what a level means. */
export const LEVELS = ["easy", "normal", "hard"] as const;
export type Level = (typeof LEVELS)[number];

/** Whoever fills an empty place is drawn from this deck, so a ring full of bots is always a mix. */
const DECK: readonly Level[] = ["easy", "easy", "normal", "normal", "hard"];

/** A different draw every time, without a server or a browser in it: `dice` returns 0 to 1, like Math.random. */
export function shuffled<T>(list: readonly T[], dice: () => number = Math.random): T[] {
  const left = [...list];
  for (let i = left.length - 1; i > 0; i--) {
    const j = Math.floor(dice() * (i + 1));
    [left[i], left[j]] = [left[j]!, left[i]!];
  }
  return left;
}
/** Levels for `count` bots, at most one hard one among five. */
export const levelsFor = (count: number, dice?: () => number): Level[] => shuffled(DECK, dice).slice(0, count);
