import { loadRelics } from "../../weapons/relics";
import { PressDesk } from "../../world/pressDesk";
import type { Kit } from "../kit";
import { paintedBoss, paintedHero } from "../painted";
import { City } from "./city";

export async function open(): Promise<Kit> {
  void loadRelics();
  return { world: (scene) => new City(scene), desk: () => new PressDesk(), hero: paintedHero, boss: paintedBoss };
}
