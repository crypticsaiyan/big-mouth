import { loadRelics } from "../../weapons/relics";
import { StreetJunk } from "../../world/junk";
import type { Kit } from "../kit";
import { paintedBoss, paintedHero } from "../painted";
import { City } from "./city";

export async function open(): Promise<Kit> {
  void loadRelics();
  return { world: (scene) => new City(scene), junk: () => new StreetJunk(), hero: paintedHero, boss: paintedBoss };
}
