import { FIRST_OUTFIT, wearable, type Outfit } from "../../shared/outfit";
import { look } from "../engine/looks/look";

/** The clothes this browser wore last time. */
export function savedOutfit(): Outfit {
  try {
    return wearable(JSON.parse(localStorage.getItem("outfit") ?? "null") ?? FIRST_OUTFIT);
  } catch {
    return FIRST_OUTFIT;
  }
}

export const saveOutfit = (o: Outfit): void => localStorage.setItem("outfit", JSON.stringify(o));

/** What the hero really shows in this look, for the boss to be rude about. */
export function shownOutfit(): Outfit {
  const o = savedOutfit();
  return look.sets ? o : { ...o, head: "loudmouth", top: "loudmouth", legs: "loudmouth" };
}
