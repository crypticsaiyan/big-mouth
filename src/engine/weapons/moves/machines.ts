import { ELEMENTS } from "./elements";
import { WILD } from "./wild";
import { BODY, type Play } from "./body";
import { ARMS } from "./arms";
import { DROP } from "./heavy-drop";
import { TANK } from "./heavy-tank";

/** Traps, engines and sports. */
export const MACHINES = {
  turret: ARMS.bullets, minefield: ARMS.grenade, catapult: ELEMENTS.boulder, guillotine: DROP.piano, sawblade: WILD.roller, firewall: WILD.geyser, broadside: TANK.tank, biker: WILD.roller, nunchucks: BODY.flurry, ballgame: ELEMENTS.ball,
} satisfies Record<string, Play>;
