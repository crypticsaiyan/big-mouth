import type { Play } from "./body";
import { catapult } from "./machines-catapult";
import { biker } from "./machines-road";
import { broadside } from "./machines-ship";
import { ballgame } from "./machines-sports";
import { nunchucks } from "./machines-sticks";
import { guillotine, minefield, sawblade } from "./machines-traps";
import { turret } from "./machines-turret";
import { firewall } from "./machines-wall";

/** Traps, engines and sports. */
export const MACHINES = {
  turret, minefield, catapult, guillotine, sawblade, firewall, broadside, biker, nunchucks, ballgame,
} satisfies Record<string, Play>;
