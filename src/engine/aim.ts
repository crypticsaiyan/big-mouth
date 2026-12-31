import { MathUtils, Ray, Vector3 } from "three";
import type { CameraMan } from "./camera";
import type { Cover } from "./world/cover";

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

/** Rings that a shot into the sky goes. */
const FAR = 2.3;
/** Meters beside a body at which a spoken attack still goes for it. */
const HELP = 1.15;

const ray = new Ray(), p = new Vector3(), q = new Vector3();

/** Where the crosshair points: a body, a crate, or the floor. Whatever is between the lens and the hero does not count. */
export function sightOf(cam: CameraMan, hero: Vector3, targets: readonly Target[], cover: Cover): Sight {
  const sight = cam.ray(ray), most = cam.size.ring * FAR, skip = Math.max(0, p.subVectors(hero, sight.origin).dot(sight.direction)) * 0.9;
  const floor = sight.direction.y < -0.001 ? -sight.origin.y / sight.direction.y : most + skip;
  const from = sight.at(skip, p);
  let far = Math.min(floor, most + skip);
  const wall = cover.stops(from, sight.at(far, q));
  if (wall < 1) far = skip + (far - skip) * wall;
  let on = -1, near = -1, help = HELP;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]!;
    // Closest that the ray comes to this body.
    let gap = Infinity, along = 0;
    for (let j = 0; j <= 8; j++) {
      p.copy(t.at).setY(t.at.y + t.tall * MathUtils.lerp(0.14, 0.94, j / 8));
      const d = Math.max(0, q.subVectors(p, sight.origin).dot(sight.direction)), distance = sight.at(d, q).distanceTo(p);
      if (distance < gap) {
        gap = distance;
        along = d;
      }
    }
    if (along < skip || along > far + 1.2) continue;
    if (gap < t.wide + help) {
      help = gap - t.wide;
      near = i;
    }
    if (gap < t.wide && along < far + 0.6) {
      far = along;
      on = i;
    }
  }
  return { at: sight.at(far, new Vector3()), on, near };
}
