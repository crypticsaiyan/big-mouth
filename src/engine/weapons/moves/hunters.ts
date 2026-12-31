import type { Play } from "./body";
import { gorilla } from "./hunters-ape";
import { zombies } from "./hunters-dead";
import { trex } from "./hunters-dino";
import { grapple } from "./hunters-grapple";
import { ninja } from "./hunters-ninja";
import { wolves } from "./hunters-pack";
import { portal } from "./hunters-portal";
import { scorpion } from "./hunters-sting";
import { whale } from "./hunters-whale";
import { sandworm } from "./hunters-worm";

/** Creatures and fighters that come when they are called. */
export const HUNTERS = { zombies, sandworm, trex, whale, wolves, gorilla, scorpion, portal, ninja, grapple } satisfies Record<string, Play>;
