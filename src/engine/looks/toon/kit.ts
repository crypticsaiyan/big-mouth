import { PressDesk } from "../../world/pressDesk";
import type { Kit } from "../kit";
import { paintedBoss } from "../painted";
import { toonHero } from "./hero";
import { Island } from "./island";

export async function open(): Promise<Kit> {
  return { world: (scene) => new Island(scene), desk: () => new PressDesk(), hero: toonHero, boss: paintedBoss };
}
