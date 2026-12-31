import { clamp } from "../../../shared/recipe";

/** How good the practice bot is. The rules, its health and its damage are the same as for people: only its head and hands change. */
export const LEVELS = ["easy", "normal", "hard"] as const;
export type Level = (typeof LEVELS)[number];

export interface Temper {
  /** Seconds between two words, least and most. */
  talks: [number, number];
  /** Chance to see through an attack, and to parry instead of rolling away. */
  reads: number;
  parries: number;
  /** Chance to understand red paint on the floor. */
  marks: number;
  /** Chance to throw a word at where somebody was, not at where they are. Whoever keeps moving is safe. */
  sloppy: number;
  /** Seconds in which it stands open between two series of blows, and how long a series is, as the chance to go on. */
  rests: number;
  goes: number;
  /** Chance to use a full meter when it thinks of a word, and to do something about a countdown. */
  dares: number;
  minds: number;
  /** Chance to use what the last hit left on the rival. See COMBOS in shared/reasons.ts. */
  combos: number;
  /** Pushes per second when two big attacks meet. */
  pushes: number;
}

const TEMPERS: Record<Level, Temper> = {
  easy: { talks: [6, 9.5], reads: 0.08, parries: 0.1, marks: 0.35, sloppy: 0.5, rests: 2.6, goes: 0.4, dares: 0.12, minds: 0.35, combos: 0, pushes: 3.8 },
  normal: { talks: [4, 6.5], reads: 0.2, parries: 0.3, marks: 0.55, sloppy: 0.25, rests: 1.7, goes: 0.55, dares: 0.35, minds: 0.65, combos: 0.3, pushes: 5 },
  hard: { talks: [2, 4.2], reads: 0.36, parries: 0.4, marks: 0.74, sloppy: 0, rests: 1.1, goes: 0.7, dares: 0.6, minds: 1, combos: 0.6, pushes: 6 },
};

/**
 * What it is like right now. `lead` runs from -1, far behind, to 1, far ahead: a bot that is winning gets careless, and
 * one that is losing wakes up a little. That keeps the fight close without touching any health.
 */
export function temperOf(level: Level, lead: number): Temper {
  const t = TEMPERS[level], k = 1 - 0.45 * clamp(lead, -0.4, 1), slow = 1 / k;
  return {
    ...t, talks: [t.talks[0] * slow, t.talks[1] * slow], reads: t.reads * k, marks: t.marks * k, rests: t.rests * slow, dares: t.dares * k, minds: t.minds * k,
    sloppy: clamp(t.sloppy + 0.3 * Math.max(0, lead), 0, 0.8),
  };
}
/** Knockouts count for more than health. */
export const leadOf = (kos: number, health: number): number => clamp(kos * 0.5 + health / 100, -1, 1);

const KEY = "bot";
const known = (x: unknown): x is Level => (LEVELS as readonly unknown[]).includes(x);
/** Everybody starts with the easy one. */
export const savedLevel = (): Level => {
  const x = localStorage.getItem(KEY);
  return known(x) ? x : "easy";
};
export const saveLevel = (level: Level): void => localStorage.setItem(KEY, level);
