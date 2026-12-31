import { bite } from "./beast";
import { BODY, type Play } from "./body";
import { MYTH } from "./myth";
import { WILD } from "./wild";
import { DROP } from "./heavy-drop";

/** Creatures and fighters that come when they are called. */
export const HUNTERS = {
  zombies: MYTH.haunt, sandworm: WILD.tentacles, trex: bite, whale: DROP.piano, wolves: WILD.stampede, gorilla: MYTH.golem, scorpion: MYTH.snake, portal: BODY.punch, ninja: MYTH.haunt, grapple: BODY.slam,
} satisfies Record<string, Play>;
