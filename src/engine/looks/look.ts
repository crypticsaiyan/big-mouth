import { asset as file } from "../../assets";

/**
 * One game, four worlds. A look decides the place, the bodies, the way light is drawn and the lettering.
 * The rules of the fight never change. The choice is read once when the page opens, so nothing has to swap shaders mid-fight.
 */
export type LookId = "toon" | "blocks" | "anime" | "legend";

export interface Look {
  id: LookId;
  name: string;
  line: string;
  /** How surfaces answer to light: smooth sculpted paint, flat drawn cels, or measured materials. */
  shade: "soft" | "cel" | "real";
  /** Thickness of the drawn outline, 0 for none. */
  ink: number;
  /** Darkening where things touch, 0 for none. */
  contact: number;
  /** The last touch on the picture. */
  grade: { film: number; exposure: number; color: number; edge: number; dark: [number, number, number]; light: [number, number, number]; glow: number; bright: number };
  sky: string;
  /** Can heads, tops and legs be swapped, or only dyed and decorated? */
  sets: boolean;
  /** Font file of the 3D letters and the family used on the big screen. */
  letters: { file: string; family: string; slant: number; line: string; fat: number };
  /** Colors that replace the ones in palette.ts. */
  colors?: Record<string, string>;
  /** Folder with weapons cut from paintings. Without one the forge builds everything from its own shapes. */
  relics?: LookId;
}

const HERO = { film: 0, exposure: 1, color: 1.12, edge: 0.42, dark: [0.94, 0.93, 1.1], light: [1.03, 1, 0.95], glow: 0.85, bright: 0.95 } satisfies Look["grade"];
const DAY = { film: 0, exposure: 1, color: 1.1, edge: 0.16, dark: [0.97, 0.98, 1.06], light: [1.02, 1.01, 0.97], glow: 0.5, bright: 1.02 } satisfies Look["grade"];

export const LOOKS: Record<LookId, Look> = {
  toon: {
    id: "toon", name: "Toon", line: "Sunny island, chunky heroes", shade: "soft", ink: 0, contact: 1, grade: DAY, sky: "#4aa8f0", sets: true,
    letters: { file: "lilita", family: "Lilita One", slant: -0.1, line: "#1c2a6b", fat: 0.07 },
    colors: { ink: "#1c2a6b", night: "#24408f", plum: "#5a3fc0", bulb: "#ffd02e", amber: "#ff9a1f", teal: "#22e0e8", dull: "#a9bfe0", floorDark: "#ffdcae", dust: "#f2d3b0", soot: "#a58fb8" },
  },
  blocks: {
    id: "blocks", name: "Blocks", line: "Everything is made of bricks", shade: "soft", ink: 0, contact: 1, grade: { ...DAY, color: 1.06 }, sky: "#6cc4ff", sets: true,
    letters: { file: "rubik-800", family: "Rubik", slant: 0, line: "#20242c", fat: 0.07 },
    colors: { ink: "#20242c", night: "#2f3640", plum: "#4a5568", bulb: "#ffcf2e", amber: "#ff8a1f", teal: "#1fc4f0", lip: "#f0323c", dull: "#a7b0bd", floorDark: "#d3dae6", dust: "#c2cbd8", soot: "#7d8796" },
  },
  anime: {
    id: "anime", name: "Anime", line: "Neon city after the rain", shade: "cel", ink: 1, contact: 0, grade: HERO, sky: "#241a4a", sets: false, relics: "anime",
    letters: { file: "dela", family: "Dela Gothic One", slant: -0.14, line: "#17102b", fat: 0.085 },
  },
  legend: {
    id: "legend", name: "Legend", line: "Dark ruins, grim giants", shade: "real", ink: 0, contact: 0, sky: "#15171a", sets: false, relics: "legend",
    grade: { film: 1, exposure: 1.22, color: 0.86, edge: 0.62, dark: [0.93, 0.99, 1.06], light: [1.05, 1, 0.92], glow: 0.75, bright: 1 },
    letters: { file: "cormorant-700", family: "Cormorant Garamond", slant: 0, line: "#0a0908", fat: 0.05 },
    colors: {
      ink: "#0a0908", night: "#14120f", plum: "#2c1a16", lip: "#c43a2a", lipDark: "#7d1c14", tongue: "#b06a5c", tooth: "#e6dac0", bulb: "#e0b765", amber: "#d98a35", teal: "#9cc4bd",
      mint: "#a9c7b4", sky: "#9db9c9", steel: "#8d9096", rust: "#8a4a26", floor: "#8a7f6e", floorDark: "#5d5548", violet: "#6d5a8e", dull: "#8d8574", dust: "#8a7f6e", soot: "#4a443b",
    },
  },
};
/** The looks a player can pick. The others are kept, but wait until this one is as good as it gets. While developing, ?look= still opens them. */
export const LOOK_ORDER: LookId[] = ["blocks"];

const isLook = (v: string | null): v is LookId => !!v && v in LOOKS;

function chosen(): LookId {
  if (typeof location === "undefined") return LOOK_ORDER[0]!;
  const asked = new URLSearchParams(location.search).get("look"), saved = localStorage.getItem("look");
  if (import.meta.env.DEV && isLook(asked)) return asked;
  return isLook(saved) && LOOK_ORDER.includes(saved) ? saved : LOOK_ORDER[0]!;
}

/** The look of this page view. */
export const look: Look = LOOKS[chosen()];

/** Remembers another look and opens the show again in it. */
export function changeLook(id: LookId): void {
  localStorage.setItem("look", id);
  const url = new URL(location.href);
  url.searchParams.delete("look");
  location.href = url.href;
}

/** Where a picture or model of this look lies. Pictures every look shares are in /tex. */
export function asset(name: string, kind: "webp" | "clay" | "hdr"): string {
  if (name.startsWith("world_")) return file(`/tex/${name}.${kind}`);
  const from = /^(relics\d?|kit)(_|$)/.test(name) && look.relics ? look.relics : look.id;
  return file(`/looks/${from}/${name}.${kind}`);
}
