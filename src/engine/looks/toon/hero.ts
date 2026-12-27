import { DoubleSide } from "three";
import { DYES, SETS, TONES, type Outfit, type SetId } from "../../../../shared/outfit";
import type { Body } from "../../actors/body";
import { loadClay, type Piece } from "../../gfx/clay";
import { matter, type Matter } from "../../gfx/matter";
import { wear } from "../wear";

/** Which joints a head, a top and a pair of trousers cover. */
const COVERS = { head: ["hood"], top: ["body", "armL", "armR", "foreL", "foreR"], legs: ["hips", "legL", "legR", "shinL", "shinR"] } as const;
/** How tall each head is above the neck, and how wide where a hat sits. */
const CROWN: Record<SetId, { y: number; r: number }> = {
  loudmouth: { y: 0.47, r: 0.2 }, agent: { y: 0.43, r: 0.19 }, popstar: { y: 0.42, r: 0.2 }, grandma: { y: 0.42, r: 0.2 }, shark: { y: 0.5, r: 0.23 }, robot: { y: 0.41, r: 0.21 },
};

/** Six painted heroes on one skeleton, so any head fits any jacket and any shoes. */
export async function toonHero(outfit: Outfit): Promise<Body> {
  const skin = TONES[outfit.tone]!;
  const first = matter();
  const materials = new Map<Piece, Matter>();
  const parts: Piece[] = [];
  let joints: Body["clay"]["joints"] = [];
  for (const slot of ["head", "top", "legs"] as const) {
    const sheet = `hero_${SETS.indexOf(outfit[slot]) + 1}`;
    const clay = await loadClay(sheet);
    const paint = matter({ painted: sheet, side: DoubleSide, dye: DYES[outfit[`${slot}Dye`]], skin, controls: first.matter });
    joints = clay.joints;
    for (const part of clay.parts) {
      if (!(COVERS[slot] as readonly string[]).includes(part.joint)) continue;
      parts.push(part);
      materials.set(part, paint);
    }
  }
  return wear({ clay: { joints, parts }, skin: [first], paint: (part) => materials.get(part)!, crown: CROWN[outfit.head], spine: { y: 0.24, z: -0.2 } }, outfit);
}
