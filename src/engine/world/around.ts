import { Vector3 } from "three";

/** A point on a circle around the middle of the arena. */
export const around = (angle: number, r: number, y = 0) => new Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);
