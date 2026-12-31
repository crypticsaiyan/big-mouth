import type { Move } from "../../../../shared/moves";
import type { Recipe } from "../../../../shared/recipe";
import type { ActWorld } from "../attacks";
import type { BuiltWeapon } from "../builder";
import { ARMS } from "./arms";
import { bite } from "./beast";
import { BODY, type Play } from "./body";
import { ELEMENTS } from "./elements";
import { GEAR } from "./gear";
import { HEAVY } from "./heavy";
import { HUNTERS } from "./hunters";
import { MACHINES } from "./machines";
import { MYTH } from "./myth";
import { MoveStage } from "./stage";
import { WILD } from "./wild";

const ALL: Record<Move, Play> = { ...BODY, ...ARMS, ...ELEMENTS, ...WILD, ...GEAR, ...MYTH, ...HEAVY, ...MACHINES, ...HUNTERS, bite };

/** Real fighting moves. Short, no camera of their own, nobody is held: you can see them coming and get out of the way. */
export function performMove(w: ActWorld, weapon: BuiltWeapon, recipe: Recipe): (dt: number) => boolean {
  const stage = new MoveStage(w, weapon, recipe);
  const step = ALL[recipe.move!](stage);
  return (dt) => {
    stage.tick(dt);
    if (!step(dt)) return false;
    stage.close();
    return true;
  };
}
