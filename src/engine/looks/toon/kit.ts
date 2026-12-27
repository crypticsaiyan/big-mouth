import { StreetJunk } from "../../world/junk";
import type { Kit } from "../kit";
import { paintedBoss } from "../painted";
import { toonHero } from "./hero";
import { Island } from "./island";

export async function open(): Promise<Kit> {
  return { world: (scene) => new Island(scene), junk: () => new StreetJunk(), hero: toonHero, boss: paintedBoss };
}
