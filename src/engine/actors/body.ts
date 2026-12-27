import type { Mesh } from "three";
import type { Clay } from "../gfx/clay";
import type { Matter } from "../gfx/matter";

/** A body before it moves: joints, pieces and what the pieces are painted with. Every look makes its own. */
export interface Body {
  clay: Clay;
  /** Pieces that turn like a toy's instead of bending like cloth and muscle. */
  stiff?: boolean;
  /** All materials that flash and freeze together. */
  skin: Matter[];
  /** Which of them a piece uses. */
  paint(part: Clay["parts"][number]): Matter;
  /** Where hats sit, measured from the neck: height of the top of the head and its half width. */
  crown?: { y: number; r: number; z?: number };
  /** Where things on the back hang, measured from the waist. */
  spine?: { y: number; z: number };
  /** Things worn, already built, by joint. */
  worn?: [joint: string, mesh: Mesh][];
}
