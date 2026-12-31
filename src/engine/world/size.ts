import { look } from "../looks/look";

/** Meters from the middle of the arena, and where a fight begins. */
export interface Size {
  /** Where two people may go. */
  ring: number;
  /** Where the hero and a boss may go. */
  edge: number;
  /** The middle of the wall in front of the crowd. */
  fence: number;
  /** How far out the lens may float over the heads of the crowd. */
  lens: number;
  /** Where each of two people starts, and where the hero starts against a boss. */
  corner: number;
  start: number;
}

const USUAL: Size = { ring: 11.4, edge: 14.2, fence: 18.7, lens: 21.4, corner: 5.2, start: 9.5 };
/** Bricks are quick to lay, so the town has room for a bigger ring. The painted looks keep the size their art was made for. */
const WIDE: Size = { ring: 14.8, edge: 18.4, fence: 23.35, lens: 23.9, corner: 6, start: 11 };

export const SIZE = look.id === "blocks" ? WIDE : USUAL;

/** Six people get almost twice the floor of two: every distance from the middle grows by this much. */
export const CROWDED = 1.35;
export const grown = (s: Size, by: number): Size => ({ ring: s.ring * by, edge: s.edge * by, fence: s.fence * by, lens: s.lens * by, corner: s.corner * by, start: s.start * by });
