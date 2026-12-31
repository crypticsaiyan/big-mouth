import type { BossId } from "../../../shared/bosses";
import type { Outfit } from "../../../shared/outfit";
import { loadKit, type Kit } from "../looks/kit";
import type { Body } from "./body";
import { Hero } from "./hero";
import { Warrior, type WarriorSpec } from "./warrior";

const SPECS: Record<BossId, WarriorSpec> = {
  rustalot: {
    id: "rustalot", height: 6.1, aim: 3.9, throwFrom: "foreL", held: ["sword", "shield"], lose: [["padL"], ["shield", "cape"]],
    legs: { ankle: 0.36, toe: 0.5, stand: [0.78, 0.4] },
    cloth: [{ joint: "cape", hold: [1, 0.3, 0.06, 0.01, 0.002], gravity: 20, body: [["hips", "head", 0.62], ["legL", "shinL", 0.45], ["legR", "shinR", 0.45], ["shinL", "footL", 0.38], ["shinR", "footR", 0.38]] }],
    stance: {
      hips: [0, -8, 0], torso: [6, -6, 0], head: [-2, 12, 0], armL: [-20, 0, -16], foreL: [-62, 14, 0], armR: [-12, 0, 20], foreR: [-38, 0, 0], sword: [-20, 0, 0],
      legL: [-12, -16, -7], shinL: [14, 0, 0], legR: [6, 20, 8], shinR: [6, 0, 0], cape: [4, 0, 0],
    },
    rest: { armR: [-4, 0, 22], foreR: [-26, 0, 0], sword: [62, 26, 0], armL: [-16, 0, -20], foreL: [-50, 24, 0] },
  },
  soup: {
    id: "soup", height: 6.6, aim: 3.7, scale: 1.14, throwFrom: "foreL", held: ["sword"], lose: [["shawl"], []], pace: 0.75,
    legs: { ankle: 0.3, toe: 0.42, stand: [0.86, 0.3] }, nod: 0.06, waist: 0.12,
    cloth: [{ joint: "shawl", hold: [1, 0.6, 0.3, 0.12, 0.05, 0.02], gravity: 18, body: [["hips", "torso", 0.9]] }],
    stance: {
      torso: [4, 0, 0], armL: [-14, 0, -20], foreL: [-30, 0, 0], armR: [-16, 0, 22], foreR: [-44, 0, 0], sword: [-10, 0, 0],
      legL: [-6, -8, -5], shinL: [10, 0, 0], legR: [4, 8, 5], shinR: [6, 0, 0],
    },
  },
  champion: {
    id: "champion", height: 6.2, aim: 3.9, throwFrom: "foreL", held: [], lose: [["padL"], ["padR"]], pace: 1.15,
    legs: { ankle: 0.36, toe: 0.5, stand: [0.76, 0.42] },
    cloth: [{ joint: "cloth", hold: [1, 0.3, 0.06, 0.01, 0.002], gravity: 20, body: [["legL", "shinL", 0.42], ["legR", "shinR", 0.42], ["shinL", "footL", 0.34], ["shinR", "footR", 0.34]] }],
    stance: {
      hips: [0, -14, 0], torso: [8, -8, 0], head: [0, 16, 0], armL: [-34, 0, -18], foreL: [-78, 20, 0], armR: [-24, 0, 20], foreR: [-86, -20, 0],
      legL: [-12, -12, -7], shinL: [14, 0, 0], legR: [6, 18, 8], shinR: [6, 0, 0],
    },
  },
};

export interface Cast {
  kit: Kit;
  /** Downloads a boss, once. Has to be done before `boss` can show it. */
  bring(id: BossId): Promise<void>;
  boss(id: BossId): Warrior;
  /** The hero in other clothes. */
  hero(outfit: Outfit): Promise<Hero>;
}

/** Fetches everything the first frame needs. The other bosses are fetched when somebody looks at them. */
export async function loadCast(outfit: Outfit, first: BossId = "rustalot"): Promise<Cast & { first: Hero }> {
  const kit = await loadKit();
  const bodies = new Map<BossId, Body>();
  const coming = new Map<BossId, Promise<void>>();
  const bring = (id: BossId): Promise<void> => {
    const known = coming.get(id);
    if (known) return known;
    const body = kit.boss(id).then((b) => void bodies.set(id, b));
    coming.set(id, body);
    // After a bad line the next click may try again.
    body.catch(() => coming.delete(id));
    return body;
  };
  const hero = async (o: Outfit) => new Hero(await kit.hero(o));
  const [start] = await Promise.all([hero(outfit), bring("rustalot"), first !== "rustalot" && bring(first)]);
  return { kit, bring, first: start, hero, boss: (id) => new Warrior({ ...SPECS[id], ...kit.build?.[id] }, bodies.get(id) ?? bodies.get("rustalot")!) };
}
