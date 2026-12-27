/**
 * A weapon recipe is the only thing the AI is allowed to decide: what the idea looks like and how it behaves.
 * Damage is never in here. See power.ts for that.
 */

import type { Boost } from "./boosts";
import type { Move } from "./moves";
import type { Beat } from "./scene";
import type { Side } from "./temper";

export const SHAPES = [
  "ball", "box", "rod", "cone", "pyramid", "ring", "disc", "dome", "pill", "tube", "wedge", "coil",
  "blade", "axe", "spike", "hook", "barrel", "gear", "wheel", "bottle", "cup", "spoon", "fork", "magnet",
  "bell", "anvil", "key", "trumpet", "propeller",
  "fish", "bird", "bee", "wing", "leaf", "flower", "mushroom", "bone", "skull", "tentacle", "paw", "hand", "heart",
  "eye", "mouth", "feather",
  "star", "bolt", "flame", "drop", "snowflake", "cloud", "crystal", "note",
  "book", "hat", "boot", "crown", "umbrella", "banana",
] as const;
export type Shape = (typeof SHAPES)[number];

export const ATTACKS = ["swing", "throw", "shoot", "drop", "beam", "swarm", "bomb", "trap", "charge", "guard", "power"] as const;
export type Attack = (typeof ATTACKS)[number];

export const ELEMENTS = [
  "none", "fire", "ice", "water", "electric", "poison", "sticky", "wind", "sound", "light", "dark", "magic",
] as const;
export type Element = (typeof ELEMENTS)[number];

export const MATERIALS = [
  "metal", "wood", "stone", "glass", "food", "flesh", "plant", "cloth", "plastic", "paper", "gold", "ice", "slime",
] as const;
export type Material = (typeof MATERIALS)[number];

export const TAGS = [
  "blade", "blunt", "pierce", "bullet", "explosive", "fire", "cold", "water", "electric", "magnetic", "acid",
  "poison", "sticky", "wind", "sound", "light", "dark", "holy", "food", "bread", "dairy", "spicy", "sweet",
  "animal", "insect", "plant", "vehicle", "toy", "music", "cloth", "paper", "metal", "wooden", "stone", "glass",
  "heavy", "tiny", "giant", "cutlery", "cleaning", "money", "love", "gross", "tech", "sport", "furniture", "container",
] as const;
export type Tag = (typeof TAGS)[number];

export type Vec3 = [number, number, number];

export interface Part {
  shape: Shape;
  at: Vec3;
  size: Vec3;
  /** Degrees, XYZ order. */
  rot: Vec3;
  /** "#rrggbb" */
  color: string;
}

export interface Recipe {
  name: string;
  /** Core noun, used to spot "sword" then "big sword". */
  base: string;
  atk: Attack;
  el: Element;
  mat: Material;
  /** 1 tiny to 5 colossal */
  size: number;
  /** 1 feather to 5 anvil */
  wt: number;
  /** Projectiles or swarm members, 1 to 12 */
  n: number;
  /** What flies out of a "shoot" weapon. */
  ammo: Shape;
  tags: Tag[];
  /** Announcer line */
  line: string;
  parts: Part[];
  /** Who it helps. Missing means it is an attack. */
  side?: Side;
  /** Only for a "power": the effects to play, in order. */
  scene?: Beat[];
  /** A real fighting move, played with its own body language and effects instead of a thing that flies. */
  move?: Move;
  /** Makes the speaker stronger for a while instead of hurting anybody. */
  boost?: Boost;
}

/** Raise this when the forge learns something big. Old armory entries are then redesigned on their next use. */
export const KIT = 3;

export const includes = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** "fish 0 .3 0 .7 .8 1.5 -90 0 0 8fd8ff" to a Part, or null when it cannot be trusted. */
export function parsePart(raw: unknown): Part | null {
  if (typeof raw !== "string") return null;
  const bits = raw.trim().split(/[\s,]+/);
  if (bits.length < 11) return null;
  const shape = bits[0]!.toLowerCase();
  if (!includes(SHAPES, shape)) return null;
  const nums = bits.slice(1, 10).map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const hex = bits[10]!.replace(/^#/, "").toLowerCase();
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/.test(hex)) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [x, y, z, sx, sy, sz, rx, ry, rz] = nums as [number, number, number, number, number, number, number, number, number];
  const size = (n: number) => clamp(Math.abs(n), 0.05, 2.4);
  return {
    shape,
    at: [clamp(x, -1.4, 1.4), clamp(y, -1.4, 1.4), clamp(z, -1.4, 1.4)],
    size: [size(sx), size(sy), size(sz)],
    rot: [rx % 360, ry % 360, rz % 360],
    color: `#${full}`,
  };
}
