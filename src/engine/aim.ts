import { MathUtils, Ray, Vector3 } from "three";
import type { CameraMan } from "./camera";
import type { Cover } from "./world/cover";
import { SIZE } from "./world/size";

/** Somebody to aim at: feet on the floor, how tall, how far from the middle a shot still touches. */
export interface Target {
  at: Vector3;
  tall: number;
  wide: number;
}
/** What the crosshair is on. */
export interface Sight {
  at: Vector3;
  /** Which target it touches, -1 for none. */
  on: number;
  /** Which target it is close enough to for a spoken attack, which is bigger than a bullet. */
  near: number;
}

const FAR = SIZE.ring * 2.3;
/** Meters beside a body at which a spoken attack still goes for it. */
const HELP = 1.15;

/** Closest that a ray comes to a standing body, and where. */
function pass(ray: Ray, t: Target): { gap: number; along: number; at: Vector3 } {
  const best = { gap: Infinity, along: 0, at: new Vector3() }, p = new Vector3(), q = new Vector3();
  for (let i = 0; i <= 8; i++) {
    p.copy(t.at).setY(t.at.y + t.tall * MathUtils.lerp(0.14, 0.94, i / 8));
    const along = Math.max(0, q.subVectors(p, ray.origin).dot(ray.direction)), gap = ray.at(along, q).distanceTo(p);
    if (gap < best.gap) Object.assign(best, { gap, along, at: q.clone() });
  }
  return best;
}

/** Where the crosshair points: a body, a crate, or the floor. Whatever is between the lens and the hero does not count. */
export function sightOf(cam: CameraMan, hero: Vector3, targets: readonly Target[], cover: Cover): Sight {
  const ray = cam.ray(), skip = Math.max(0, new Vector3().subVectors(hero, ray.origin).dot(ray.direction)) * 0.9;
  const floor = ray.direction.y < -0.001 ? -ray.origin.y / ray.direction.y : FAR + skip;
  const from = ray.at(skip, new Vector3());
  let far = Math.min(floor, FAR + skip);
  const wall = cover.stops(from, ray.at(far, new Vector3()));
  if (wall < 1) far = skip + (far - skip) * wall;
  let on = -1, near = -1, help = HELP, at = ray.at(far, new Vector3());
  targets.forEach((t, i) => {
    const p = pass(ray, t);
    if (p.along < skip || p.along > far + 1.2) return;
    if (p.gap < t.wide + help) {
      help = p.gap - t.wide;
      near = i;
    }
    if (p.gap < t.wide && p.along < far + 0.6) {
      far = p.along;
      on = i;
      at = p.at;
    }
  });
  return { at, on, near };
}
