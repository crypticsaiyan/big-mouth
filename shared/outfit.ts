/**
 * What a player wears. The same words work in every look: each look has its own version of each piece.
 * Kept as short plain words, so a run can store it and an angry boss can complain about it.
 */
export const SETS = ["loudmouth", "agent", "popstar", "grandma", "shark", "robot"] as const;
export const HATS = ["none", "cone", "crown", "propeller", "tophat", "pot", "duck", "horns", "halo"] as const;
export const BACKS = ["none", "megaphone", "jetpack", "guitar", "wings", "turtle", "balloon"] as const;
/** From light to dark. */
export const TONES = ["#ffdcc2", "#f7c39c", "#e5a273", "#c98352", "#a4633a", "#7d4628", "#5a301c", "#8fd0a0"] as const;
/** How far around the color wheel a piece is turned. The first one is its own color. */
export const DYES = [0, 0.09, 0.2, 0.36, 0.5, 0.62, 0.75, 0.88] as const;

export type SetId = (typeof SETS)[number];
export type HatId = (typeof HATS)[number];
export type BackId = (typeof BACKS)[number];
export interface Outfit {
  head: SetId;
  top: SetId;
  legs: SetId;
  hat: HatId;
  back: BackId;
  /** Places in TONES and DYES. */
  tone: number;
  headDye: number;
  topDye: number;
  legsDye: number;
}

export const FIRST_OUTFIT: Outfit = { head: "loudmouth", top: "loudmouth", legs: "loudmouth", hat: "none", back: "none", tone: 1, headDye: 0, topDye: 0, legsDye: 0 };

const among = <T extends string>(list: readonly T[], v: unknown, otherwise: T): T => (list.includes(v as T) ? (v as T) : otherwise);
const place = (size: number, v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < size ? (v as number) : 0);

/** Accepts anything that was saved or sent and always answers with something wearable. */
export function wearable(raw: unknown): Outfit {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    head: among(SETS, o.head, "loudmouth"), top: among(SETS, o.top, "loudmouth"), legs: among(SETS, o.legs, "loudmouth"),
    hat: among(HATS, o.hat, "none"), back: among(BACKS, o.back, "none"),
    tone: o.tone === undefined ? FIRST_OUTFIT.tone : place(TONES.length, o.tone),
    headDye: place(DYES.length, o.headDye), topDye: place(DYES.length, o.topDye), legsDye: place(DYES.length, o.legsDye),
  };
}

/** A tenth of the size, for rows that are read and written all the time. */
export const packOutfit = (o: Outfit): string =>
  [SETS.indexOf(o.head), SETS.indexOf(o.top), SETS.indexOf(o.legs), HATS.indexOf(o.hat), BACKS.indexOf(o.back), o.tone, o.headDye, o.topDye, o.legsDye].join(" ");
export function unpackOutfit(look: string): Outfit {
  const [head, top, legs, hat, back, tone, headDye, topDye, legsDye] = look.split(" ").map(Number) as [number, number, number, number, number, number, number, number, number];
  return wearable({ head: SETS[head], top: SETS[top], legs: SETS[legs], hat: HATS[hat], back: BACKS[back], tone, headDye, topDye, legsDye });
}

export function randomOutfit(roll: () => number = Math.random): Outfit {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(roll() * list.length)]!;
  const dye = () => (roll() < 0.5 ? 0 : Math.floor(roll() * DYES.length));
  return { head: pick(SETS), top: pick(SETS), legs: pick(SETS), hat: roll() < 0.4 ? "none" : pick(HATS), back: roll() < 0.3 ? "none" : pick(BACKS), tone: Math.floor(roll() * TONES.length), headDye: dye(), topDye: dye(), legsDye: dye() };
}

export const PIECE_NAMES: Record<SetId | HatId | BackId, string> = {
  loudmouth: "Loudmouth", agent: "Banana Agent", popstar: "Popstar", grandma: "Grandma", shark: "Shark Kid", robot: "Robot",
  none: "Nothing", cone: "Traffic cone", crown: "Crown", propeller: "Propeller cap", tophat: "Top hat", pot: "Cooking pot", duck: "Rubber duck", horns: "Horns", halo: "Halo",
  megaphone: "Megaphone", jetpack: "Jetpack", guitar: "Guitar", wings: "Wings", turtle: "Turtle shell", balloon: "Balloon",
};

const lower = (id: SetId | HatId | BackId) => PIECE_NAMES[id].toLowerCase();

/** The odd things about an outfit, for a boss to be angry about. Empty when there is nothing to laugh at. */
export function describe(o: Outfit): string {
  const worn: string[] = [];
  if (o.top !== "loudmouth") worn.push(`${lower(o.top)} clothes`);
  if (o.hat !== "none") worn.push(`a ${lower(o.hat)} as a hat`);
  if (o.back !== "none") worn.push(o.back === "wings" ? "wings on the back" : `a ${lower(o.back)} on the back`);
  return worn.length > 2 ? `${worn[0]}, ${worn[1]} and ${worn[2]}` : worn.join(" and ");
}

const JABS: Partial<Record<SetId | HatId | BackId, string>> = {
  cone: "You wear a TRAFFIC CONE? On your HEAD?", crown: "A crown? Of WHAT? The food court?", propeller: "Will that little propeller fly you home?",
  tophat: "A top hat! Did somebody order a magician?", pot: "That is a cooking pot. You know that, yes?", duck: "There is a DUCK on your head. It is judging me.",
  horns: "Horns! Adorable. Mine are bigger.", halo: "A halo? We both know you did not earn that.",
  megaphone: "A megaphone? You are loud ENOUGH.", jetpack: "A jetpack! Planning to leave early?", guitar: "If you play ONE song I am leaving.",
  wings: "Wings! And still you will land on your face.", turtle: "A turtle shell? Bold. Slow, but bold.", balloon: "Did the birthday party let you out?",
  agent: "I am about to fight a BANANA?", popstar: "No autographs. Put the glasses down.", grandma: "I am NOT fighting somebody's grandmother!",
  shark: "Is the little fish lost?", robot: "Beep boop. Did I say that right?",
};

/** What a boss blurts out about the clothes at the start. Null for the plain outfit. */
export function jab(o: Outfit, roll: () => number = Math.random): string | null {
  const said = [o.hat, o.back, o.head].flatMap((id) => JABS[id] ?? []);
  return said[Math.floor(roll() * said.length)] ?? null;
}
