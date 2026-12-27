import { DoubleSide } from "three";
import type { BossId } from "../../../shared/bosses";
import { DYES, TONES, type Outfit } from "../../../shared/outfit";
import type { Body } from "../actors/body";
import { loadClay } from "../gfx/clay";
import { matter } from "../gfx/matter";
import { wear } from "./wear";

/** Bosses and heroes cut from paintings (see art/paint.py). */
export async function paintedBoss(id: BossId): Promise<Body> {
  const clay = await loadClay(id);
  const skin = matter({ painted: id, side: DoubleSide });
  return { clay, skin: [skin], paint: () => skin };
}

const LOWER = new Set(["hips", "legL", "legR", "shinL", "shinR"]);

/** One painted hero whose clothes can be dyed. */
export async function paintedHero(outfit: Outfit): Promise<Body> {
  const clay = await loadClay("hero");
  const tone = outfit.tone === 1 ? undefined : TONES[outfit.tone];
  const head = matter({ painted: "hero", side: DoubleSide, dye: DYES[outfit.headDye], skin: tone });
  const make = (dye: number) => matter({ painted: "hero", side: DoubleSide, dye: DYES[dye], skin: tone, controls: head.matter });
  const top = make(outfit.topDye), legs = make(outfit.legsDye);
  return wear({ clay, skin: [head], paint: ({ joint }) => (joint === "hood" ? head : LOWER.has(joint) ? legs : top), crown: { y: 0.35, r: 0.17 }, spine: { y: 0.4, z: -0.24 } }, outfit);
}
