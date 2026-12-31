import { product, type Boost } from "./boosts";
import type { Move } from "./moves";
import type { Recipe } from "./recipe";
import { meaningOf, type Effect } from "./scene";

/**
 * Why you would say this attack and not another one. Damage is only half of it: every kind leaves something behind that
 * the next word can use. Fire keeps burning, water makes lightning worse, a black hole eats what the rival has built up.
 */
export const REASONS = [
  "burn", "soak", "chill", "shock", "venom", "stuck", "gust", "rattle", "dazzle", "drain", "hex",
  "breaker", "pierce", "flat", "disarm", "pester", "snare", "wreck", "blast", "flak", "melt",
  "realm", "halt", "void", "sever", "spirit", "crush", "flood", "storm", "mercy", "scorch", "bind", "night", "doom", "reel", "heavy", "taken",
] as const;
export type Reason = (typeof REASONS)[number];

export interface After {
  /** Over the head of whoever was hit, and on their health plate. */
  title: string;
  /** For whoever says it. */
  tells: string;
  /** For whoever has it: how to live with it. */
  cure?: string;
  color: string;
  /** How long it stays. Zero is over at once. */
  seconds: number;
  /** Health lost each second. */
  dot?: number;
  /** Mana lost at once. */
  mana?: number;
  /** Counts this many times against a big attack that is counting down. */
  strain?: number;
  /** Part of the damage that heals the speaker. */
  feeds?: number;
  /** Part of the damage that hurts the speaker. */
  self?: number;
  /** Ignores what makes the target harder to hurt. */
  pierce?: boolean;
  /** Boosts it ends: one, or all. "steal" hands the newest one to the speaker. */
  ends?: readonly Boost[] | "all" | "steal";
  /** Whatever the target holds falls down. */
  drops?: boolean;
  /** No healing while it lasts. */
  sick?: boolean;
  /** Lightning hurts more, ice holds longer. */
  wet?: boolean;
  /** Multiplies running. */
  slow?: number;
  /** No rolling, no jumping. */
  root?: boolean;
  /** Arms too busy to parry. */
  clumsy?: boolean;
  /** Seconds in which nothing moves at all. */
  stun?: number;
  /** Multiplies how far it throws, and how high. */
  push?: number;
  lift?: number;
  blind?: boolean;
}

export const AFTER: Record<Reason, After> = {
  // What it is made of.
  burn: { title: "Burning", tells: "Keeps burning until they roll it out.", cure: "Roll to put it out", color: "#ff7a1f", seconds: 4, dot: 2 },
  soak: { title: "Soaked", tells: "Washes them away. Lightning hits a wet body half again as hard.", cure: "Beware of lightning and ice", color: "#3fa9ff", seconds: 7, wet: true, push: 1.7 },
  chill: { title: "Frozen", tells: "Slow feet. Somebody wet freezes solid.", color: "#a5ecff", seconds: 3, slow: 0.45 },
  shock: { title: "Shocked", tells: "Locks the legs and burns 15 mana.", color: "#ffe14a", seconds: 0.7, stun: 0.6, mana: 15 },
  venom: { title: "Poisoned", tells: "Eats health slowly, and nothing heals.", cure: "No healing for now", color: "#a6e22e", seconds: 7, dot: 1, sick: true },
  stuck: { title: "Stuck", tells: "No rolling and no jumping.", cure: "Parry, you cannot roll", color: "#ffb52e", seconds: 3, root: true, slow: 0.7 },
  gust: { title: "Blown away", tells: "Throws them far, and what they hold flies off.", color: "#c9f7ff", seconds: 0, push: 1.9, lift: 6, drops: true },
  rattle: { title: "Rattled", tells: "Shatters a countdown, and no parry for a while.", cure: "Roll, you cannot parry", color: "#ff7ad1", seconds: 3, strain: 3, clumsy: true },
  dazzle: { title: "Dazzled", tells: "They see nothing for a moment.", color: "#fff3b0", seconds: 2.6, blind: true, ends: ["ghost"] },
  drain: { title: "Drained", tells: "A third of the damage heals you.", color: "#9a5cff", seconds: 0, feeds: 0.34 },
  hex: { title: "Hexed", tells: "Steals the newest boost of the rival.", color: "#ff6bf0", seconds: 0, ends: "steal" },
  // How it is done, when it is made of nothing special.
  breaker: { title: "Interrupted", tells: "Breaks a big attack twice as fast.", color: "#ffd98a", seconds: 0, strain: 2 },
  pierce: { title: "Pierced", tells: "Goes straight through armor.", color: "#e8ecff", seconds: 0, pierce: true },
  flat: { title: "Flattened", tells: "Leaves them on the floor for a second.", color: "#d9b48a", seconds: 0, stun: 1 },
  disarm: { title: "Disarmed", tells: "Knocks the thing out of their hand.", color: "#ffd98a", seconds: 0, drops: true },
  pester: { title: "Pestered", tells: "Too busy to parry, and slow.", cure: "Roll, you cannot parry", color: "#ffcf5a", seconds: 3, clumsy: true, slow: 0.75 },
  snare: { title: "Caught", tells: "No rolling and no jumping.", cure: "Parry, you cannot roll", color: "#c98a4a", seconds: 2.5, root: true },
  wreck: { title: "Run over", tells: "Throws them across the ring and takes their weapon.", color: "#ffb08a", seconds: 0, push: 1.6, drops: true },
  blast: { title: "Blasted", tells: "Clears everything away: clones, ghosts, whoever flies.", color: "#ff9a3a", seconds: 0, push: 1.8, ends: ["clones", "ghost", "fly"] },
  flak: { title: "Shot down", tells: "Brings down whoever flies.", color: "#ffe2a0", seconds: 0, ends: ["fly", "jump"] },
  melt: { title: "Melted", tells: "Burns armor and mirrors off the body.", color: "#ffd54a", seconds: 0, ends: ["armor", "mirror", "thorns"] },
  // Moves with an idea of their own.
  reel: { title: "Reeled in", tells: "Drags them to your feet, and their hands are empty.", color: "#ffd98a", seconds: 0, drops: true },
  heavy: { title: "Too heavy", tells: "Pulls flyers down. No jumping, no rolling, slow feet.", cure: "Parry, you cannot roll", color: "#b48bff", seconds: 2.6, root: true, slow: 0.55, ends: ["fly", "jump"] },
  taken: { title: "Abducted", tells: "Hangs them in the air with empty hands. No parry up there.", cure: "Roll once you land, you cannot parry", color: "#7dff9a", seconds: 1.6, drops: true, clumsy: true },
  // The big ones.
  realm: { title: "Trapped", tells: "The arena becomes yours, and your words get stronger. It hurts nobody by itself.", color: "#b07bff", seconds: 0 },
  halt: { title: "Time stopped", tells: "Only you move for a while. It hurts nobody, that is up to you.", color: "#d8f0ff", seconds: 0, stun: 4.5 },
  void: { title: "Swallowed", tells: "Eats their boosts, their weapon and 40 mana.", color: "#7a4dff", seconds: 0, mana: 40, ends: "all", drops: true },
  sever: { title: "Severed", tells: "Cuts through armor, and through bracing.", color: "#ffffff", seconds: 0, pierce: true, ends: ["clones", "mirror"] },
  spirit: { title: "Overwhelmed", tells: "The less health you have, the harder it hits.", color: "#7fd8ff", seconds: 0, push: 1.6 },
  crush: { title: "Crushed", tells: "Pins them to the floor.", color: "#ffd0a0", seconds: 0, stun: 1.8 },
  flood: { title: "Soaked", tells: "Washes them to the fence, dripping wet.", cure: "Beware of lightning and ice", color: "#3fa9ff", seconds: 10, wet: true, push: 2.4, drops: true },
  storm: { title: "Shocked", tells: "Burns 35 mana and locks the legs.", color: "#ffe14a", seconds: 1.2, stun: 1.2, mana: 35 },
  mercy: { title: "Judged", tells: "Half of the damage heals you.", color: "#fff0b0", seconds: 0, feeds: 0.5 },
  scorch: { title: "Burning", tells: "Sets them on fire for a long time.", cure: "Roll to put it out", color: "#ff6a1f", seconds: 7, dot: 2 },
  bind: { title: "Bound", tells: "No rolling, no jumping, no parry.", color: "#c9a0ff", seconds: 4.5, root: true, clumsy: true, slow: 0.6 },
  night: { title: "In the dark", tells: "They see nothing for four seconds.", color: "#6a4dff", seconds: 4, blind: true },
  doom: { title: "Blown up", tells: "Ends all boosts. A quarter of it hits you too.", color: "#ff7a1f", seconds: 0, ends: "all", self: 0.25 },
};

/** Scenes have several effects. The first of these decides what the attack is about. */
const SCENES: readonly [Effect, Reason][] = [
  ["vortex", "void"], ["orb", "spirit"], ["rift", "sever"], ["slash", "sever"], ["chains", "bind"], ["giant", "crush"], ["wave", "flood"], ["lightning", "storm"],
  ["pillar", "mercy"], ["rain", "scorch"], ["spikes", "bind"], ["beam", "melt"], ["clones", "hex"], ["dark", "night"], ["portal", "drain"], ["explosion", "doom"], ["aura", "breaker"],
];
const MADE_OF: Record<Exclude<Recipe["el"], "none">, Reason> = {
  fire: "burn", ice: "chill", water: "soak", electric: "shock", poison: "venom", sticky: "stuck", wind: "gust", sound: "rattle", light: "dazzle", dark: "drain", magic: "hex",
};
const DONE_BY: Record<Exclude<Recipe["atk"], "power" | "guard">, Reason> = {
  swing: "breaker", throw: "disarm", shoot: "flak", drop: "flat", beam: "melt", swarm: "pester", bomb: "blast", trap: "snare", charge: "wreck",
};

const ITS_OWN: Partial<Record<Move, Reason>> = { whip: "reel", gravity: "heavy", ufo: "taken", grapple: "flat", minefield: "blast" };

/** What an attack leaves behind. Null for words that are no attack. */
export function reasonOf(r: Recipe): Reason | null {
  if (r.boost || r.atk === "guard" || (r.side && r.side !== "foe")) return null;
  if (r.atk === "power") {
    const meaning = meaningOf(r);
    if (meaning !== "attack") return meaning === "domain" ? "realm" : "halt";
    return SCENES.find(([fx]) => r.scene?.some((b) => b.fx === fx))?.[1] ?? (r.el === "ice" ? "chill" : "doom");
  }
  // A whip on fire burns, but gravity stays gravity and a saucer takes people away.
  const own = r.move && ITS_OWN[r.move];
  if (own && (r.el === "none" || r.move !== "whip")) return own;
  if (r.el !== "none") return MADE_OF[r.el];
  // Anything with an edge or a point finds the gap in the armor.
  return r.tags.includes("blade") || r.tags.includes("pierce") ? "pierce" : DONE_BY[r.atk];
}
export const afterOf = (r: Recipe): After | null => {
  const reason = reasonOf(r);
  return reason && AFTER[reason];
};

/** Something that sticks to a player for a while. */
export interface Ail {
  kind: Reason;
  until: number;
}
export const has = (ails: Iterable<Reason>, what: "wet" | "sick" | "root" | "clumsy" | "blind"): boolean => {
  for (const a of ails) if (AFTER[a][what]) return true;
  return false;
};
export const pace = (ails: Iterable<Reason>): number => {
  let slowest = 1;
  for (const a of ails) slowest = Math.min(slowest, AFTER[a].slow ?? 1);
  return slowest;
};
/** Health somebody loses per second to everything that sticks to them. */
export const dripping = (ails: Iterable<Reason>): number => {
  let all = 0;
  for (const a of ails) all += AFTER[a].dot ?? 0;
  return all;
};

/** Lightning on wet skin. */
export const WET = 1.5;

/** Two attacks that belong together: the second one uses what the first one left behind. */
export interface Combo {
  title: string;
  /** What has to stick to them. */
  on: readonly Reason[];
  /** What the player should say now, on the plate of the rival. */
  next: string;
  /** Attacks that do it, for the crowd and the practice bot. */
  say: readonly string[];
  color: string;
  force: number;
  fits(r: Recipe): boolean;
}
const heavyHand = (r: Recipe): boolean => r.el === "none" && r.tags.some((t) => t === "blunt" || t === "heavy" || t === "explosive");
export const COMBOS: readonly Combo[] = [
  { title: "Electrocuted!", on: ["soak", "flood"], next: "lightning", say: ["lightning strike", "thunder punch", "tesla coil"], color: "#ffe14a", force: WET, fits: (r) => r.el === "electric" },
  { title: "Shattered!", on: ["chill"], next: "a heavy hit", say: ["body slam", "wrecking ball", "gorilla smash", "headbutt"], color: "#dff6ff", force: 1.4, fits: heavyHand },
  { title: "Firestorm!", on: ["burn", "scorch"], next: "wind", say: ["tornado", "wind blade", "feather storm"], color: "#ff7a1f", force: 1.4, fits: (r) => r.el === "wind" },
  { title: "Toxic blast!", on: ["venom"], next: "fire", say: ["fireball", "flamethrower", "wall of fire"], color: "#c6ff3a", force: 1.4, fits: (r) => r.el === "fire" },
  { title: "Nightmare!", on: ["dazzle", "night"], next: "shadows", say: ["shadow slash", "grim reaper", "ghost ship"], color: "#b07bff", force: 1.4, fits: (r) => r.el === "dark" },
];
/** The combo an attack makes on somebody with these ails. */
export function comboOf(r: Recipe, ails: Iterable<Reason>): Combo | null {
  if (r.boost) return null;
  const stuck = new Set(ails);
  return COMBOS.find((c) => c.on.some((a) => stuck.has(a)) && c.fits(r)) ?? null;
}
/** What would work on them right now. */
export const openings = (ails: Iterable<Reason>): Combo[] => {
  const stuck = new Set(ails);
  return COMBOS.filter((c) => c.on.some((a) => stuck.has(a)));
};

/** How much harder or softer an attack lands on somebody, from what they wear and what sticks to them. */
export function bite(r: Recipe, boosts: Iterable<Boost>, ails: Iterable<Reason>): number {
  const takes = product(boosts, "takes");
  return (afterOf(r)?.pierce ? Math.max(1, takes) : takes) * (comboOf(r, ails)?.force ?? 1);
}
/** The spirit bomb listens to how much its speaker has suffered. */
export const COMEBACK = 0.5;
export const despair = (r: Recipe, hp: number): number => (reasonOf(r) === "spirit" ? 1 + COMEBACK * (1 - hp / 100) : 1);
