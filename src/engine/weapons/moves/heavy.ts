import type { Play } from "./body";
import { AIR } from "./heavy-air";
import { CAGE } from "./heavy-cage";
import { DROP } from "./heavy-drop";
import { MECH } from "./heavy-mech";
import { SKY_MACHINES } from "./heavy-sky";
import { SWING } from "./heavy-swing";
import { TANK } from "./heavy-tank";

/** Machines and heavy things from above. */
export const HEAVY = { ...DROP, ...TANK, ...MECH, ...AIR, ...SWING, ...CAGE, ...SKY_MACHINES } satisfies Record<string, Play>;
