import { describe, expect, it } from "vitest";
import { moveRecipe } from "../shared/moves";

/** What people shout, and what they mean by it. */
const MEANT: Record<string, string> = {
  "sentry turret": "turret", minefield: "minefield", catapult: "catapult", guillotine: "guillotine", "rolling saw": "sawblade", "wall of fire": "firewall", "ghost ship": "broadside", motorcycle: "biker", nunchucks: "nunchucks", "soccer ball": "ballgame",
  zombies: "zombies", "zombie horde": "zombies", sandworm: "sandworm", "T-Rex!": "trex", "whale drop": "whale", wolves: "wolves", "angry dogs": "wolves", "gorilla smash": "gorilla", "scorpion sting": "scorpion", "portal punch": "portal", "ninja ambush": "ninja", "judo throw": "grapple",
  // Older attacks keep their words.
  "ninja star": "knives", "ninja kick": "kick", "wolf bite": "bite", "machine gun": "bullets", "land mine": "grenade", "rolling boulder": "roller", "elephant stampede": "stampede",
};

describe("the second box of attacks", () => {
  it.each(Object.entries(MEANT))("%s", (said, move) => expect(moveRecipe(said)?.move).toBe(move));
});
