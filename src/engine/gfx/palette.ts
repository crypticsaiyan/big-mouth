import { Color } from "three";
import { look } from "../looks/look";

/** One palette for everything that is not a painting. This one comes from the hero: indigo ink, cream coat, orange piping, cyan streak, red lips. Other looks replace some of it. */
const HOUSE = {
  ink: "#17102b",
  night: "#251a47",
  plum: "#3c2a6b",
  lip: "#ff2b45",
  lipDark: "#a80f2a",
  tongue: "#ff7d8a",
  tooth: "#fff6e8",
  bulb: "#ffb01f",
  amber: "#ff7d14",
  teal: "#19d4cf",
  mint: "#6df0b0",
  sky: "#6fc3ff",
  steel: "#8f93ad",
  rust: "#d95b2b",
  floor: "#6f6690",
  floorDark: "#b9a8e0",
  violet: "#8a5cff",
  dull: "#a99fc4",
  dust: "#8d7ba8",
  soot: "#4b3a66",
} as const;
export const P: Record<keyof typeof HOUSE, string> = { ...HOUSE, ...look.colors };

export const ELEMENT_COLOR: Record<string, string> = {
  none: "#ffb01f", fire: "#ff6a14", ice: "#7fe0ff", water: "#2f9dff", electric: "#8fb4ff", poison: "#8de02a",
  sticky: "#ffb01f", wind: "#a8f0e0", sound: "#ff7de0", light: "#ffe36b", dark: "#7a3cff", magic: "#d65cff",
};

export const col = (hex: string) => new Color(hex);
