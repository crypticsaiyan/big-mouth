import type { Attack, Part, Shape, Vec3 } from "./recipe";
import { iconFor, isPlain, shapeOf } from "./shapeWords";

/**
 * Small AI models know what an alarm clock looks like, but they are bad at 3D coordinates. So the AI only says
 * "bell top-left round 2 yellow" and this file works out where that goes. Parts always touch the body.
 */
export const COLORS = {
  red: "#e5303b", orange: "#ff7a1f", yellow: "#ffc52e", lime: "#b7d94c", green: "#3fa34d", teal: "#19b5a5", sky: "#5fd3ff",
  blue: "#2f6fe0", navy: "#2b3a67", purple: "#7a2bd6", pink: "#ff7a8a", brown: "#7a3b1d", tan: "#e0a044", cream: "#fff1d6",
  cyan: "#3fe0e8", gold: "#ffb81f", violet: "#9a5bff", magenta: "#ff4fc8",
  white: "#ffffff", silver: "#cfd6e6", gray: "#8d93a8", black: "#2a1430",
} as const;
export const FORMS = ["round", "tall", "long", "wide", "flat"] as const;
type Form = (typeof FORMS)[number];
export const PLACES = ["center", "top", "bottom", "left", "right", "front", "back", "sides", "corners", "around", "face"] as const;

export const MAX_BUILT = 16;

/** Shapes that stand along y, so "long" and "wide" turn them instead of stretching them. */
const UPRIGHT = new Set<Shape>([
  "rod", "cone", "pyramid", "pill", "tube", "coil", "blade", "spike", "hook", "barrel", "bottle", "cup", "spoon", "fork", "key",
  "trumpet", "feather", "leaf", "bone", "tentacle", "flame", "drop", "crystal", "banana", "umbrella", "bolt",
]);
/** Shapes drawn like a coin, facing the enemy. "flat" lays them down. */
const COIN = new Set<Shape>(["disc", "ring", "gear", "star", "snowflake", "flower", "propeller", "heart"]);
const ANIMAL = new Set<Shape>(["fish", "bird", "bee", "boot"]);

const BODY = [0.75, 0.9, 1.05, 1.2, 1.35];
const EXTRA = [0.3, 0.42, 0.56, 0.74, 0.95];
const AXIS: Record<string, [number, number]> = { left: [0, -1], right: [0, 1], bottom: [1, -1], top: [1, 1], back: [2, -1], front: [2, 1] };

interface Piece {
  shape: Shape;
  place: string[];
  form: Form;
  size: number;
  color: string;
}

/** One line from the AI. Unknown words are ignored, only a shape we can build is required. */
function readPiece(raw: unknown): Piece | null {
  if (typeof raw !== "string") return null;
  const words = raw.toLowerCase().split(/[\s,]+/);
  const shape = words.flatMap((w) => w.split("-")).map(shapeOf).find((s) => s !== undefined);
  if (!shape) return null;
  const color = words.find((w) => w in COLORS) as keyof typeof COLORS | undefined;
  const size = Number(words.find((w) => /^[1-5]$/.test(w)) ?? 3);
  // "bell top-left" is the format, but "tear-left" and "bell top left" say the same thing.
  const said = words.flatMap((w) => w.split("-")).filter((w) => (PLACES as readonly string[]).includes(w));
  const place = said.length ? said.slice(0, 2) : ["center"];
  let form: Form = FORMS.find((f) => words.includes(f)) ?? "round";
  // A "round" rod is a tin can. Sticks look right when they point away from the body.
  if (shape === "rod" && form === "round") form = /front|back/.test(place[0]!) ? "long" : /left|right|sides/.test(place[0]!) ? "wide" : "tall";
  return { shape, place, form, size, color: color ? COLORS[color] : COLORS.silver };
}

/** Scale and turn for a shape, plus the space it takes up afterwards. */
function mold(shape: Shape, form: Form, k: number): { size: Vec3; rot: Vec3; box: Vec3 } {
  const s = (x: number, y: number, z: number): Vec3 => [x * k, y * k, z * k];
  const upright = UPRIGHT.has(shape);
  if (form === "flat") return COIN.has(shape) ? { size: s(1.2, 1.2, 0.6), rot: [-90, 0, 0], box: s(1.2, 0.2, 1.2) } : { size: s(1.25, 0.35, 1.25), rot: [0, 0, 0], box: s(1.25, 0.35, 1.25) };
  if (form === "tall") return { size: s(0.6, 1.5, 0.6), rot: [0, 0, 0], box: s(0.6, 1.5, 0.6) };
  if (form === "long") {
    return upright ? { size: s(0.6, 1.5, 0.6), rot: [90, 0, 0], box: s(0.6, 0.6, 1.5) } : { size: s(0.75, 0.75, 1.5), rot: [0, 0, 0], box: s(0.75, 0.75, 1.5) };
  }
  if (form === "wide") {
    return upright ? { size: s(0.6, 1.5, 0.6), rot: [0, 0, 90], box: s(1.5, 0.6, 0.6) } : { size: s(1.5, 0.8, 0.8), rot: [0, 0, 0], box: s(1.5, 0.8, 0.8) };
  }
  if (shape === "wheel") return { size: s(0.45, 1, 1), rot: [0, 0, 0], box: s(0.45, 1, 1) };
  return { size: s(1, 1, 1), rot: [0, 0, 0], box: s(1, 1, COIN.has(shape) ? 0.3 : ANIMAL.has(shape) ? 1.1 : 1) };
}

/** Turns the AI's list into placed parts. The first piece is the body, everything else is attached to its surface. */
export function assemble(raw: readonly unknown[], atk: Attack, idea: string): Part[] {
  const seen = new Set<string>();
  const pieces = raw.map(readPiece).filter((p): p is Piece => {
    const key = p ? [p.shape, p.place, p.form, p.size].join() : "";
    return p !== null && !seen.has(key) && Boolean(seen.add(key));
  });
  const first = pieces.shift();
  if (!first) return [];
  const icon = iconFor(idea);
  if (icon && isPlain(first.shape) && !pieces.some((p) => p.shape === icon)) Object.assign(first, { shape: icon, form: "round" });
  const body = mold(first.shape, first.form, BODY[first.size - 1]!);
  const half = body.box.map((n) => n / 2) as Vec3;
  const parts: Part[] = [{ shape: first.shape, at: [0, 0, 0], size: body.size, rot: body.rot, color: first.color }];
  const put = (p: Piece, m: { size: Vec3; rot: Vec3 }, at: Vec3, rot: Vec3 = m.rot) => {
    if (parts.length < MAX_BUILT) parts.push({ shape: p.shape, at, size: m.size, rot, color: p.color });
  };

  /** How far each side already reaches, so a hat lands on the head and not inside it. */
  const reach = new Map<string, number>();
  for (const p of pieces) {
    const m = mold(p.shape, p.form, EXTRA[p.size - 1]!);
    const own = m.box.map((n) => n / 2) as Vec3;
    const spot = p.place[0]!;
    if (spot === "around") {
      // Six copies in a circle, each pointing outward.
      const r = Math.max(half[0], half[1]) + own[1] * 0.6;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        put(p, m, [-Math.sin(a) * r, Math.cos(a) * r, 0], [0, 0, (a * 180) / Math.PI]);
      }
    } else if (spot === "corners") {
      for (const x of [-1, 1]) for (const z of [-1, 1]) put(p, m, [x * half[0] * 0.85, -half[1] - own[1] * 0.35, z * half[2] * 0.7]);
    } else if (spot === "face") {
      for (const x of [-1, 1]) put(p, m, [x * Math.max(half[0] * 0.4, own[0] * 0.9), half[1] * 0.35, half[2] * 0.85 + own[2] * 0.3]);
    } else if (spot === "sides") {
      const x = half[0] * 0.92 + own[0] * 0.55;
      // Wings and hands are drawn for one side, so the other one is mirrored.
      put(p, m, [x, 0, 0]);
      put(p, { ...m, size: [-m.size[0], m.size[1], m.size[2]] }, [-x, 0, 0], [m.rot[0], -m.rot[1], -m.rot[2]]);
    } else {
      const at: Vec3 = [0, 0, 0];
      const steps = p.place.map((w) => AXIS[w]).filter((a): a is [number, number] => a !== undefined);
      const [main, ...rest] = steps;
      if (main) {
        const key = p.place.join("-");
        const [axis, sign] = main as [0 | 1 | 2, number];
        const surface = reach.get(key) ?? half[axis] * (rest.length ? 0.8 : 0.95);
        at[axis] = sign * (surface + own[axis] * 0.7);
        reach.set(key, surface + own[axis] * 1.6);
        for (const [a, s] of rest as [0 | 1 | 2, number][]) at[a] = s * half[a] * 0.68;
      }
      put(p, m, at);
    }
  }

  // Something you swing needs somewhere to hold it.
  const held = first.form === "tall" || pieces.some((p) => p.place.includes("bottom"));
  if (atk === "swing" && !held && parts.length < MAX_BUILT) parts.push({ shape: "rod", at: [0, -half[1] - 0.35, 0], size: [0.2, 0.95, 0.2], rot: [0, 0, 0], color: COLORS.brown });
  return parts;
}
