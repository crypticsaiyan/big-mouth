import { Group } from "three";
import type { Screen } from "../../world/world";

/** Nothing hangs over the ruins, so the sky stays open. The interface speaks instead. */
export class OpenSky implements Screen {
  readonly root = new Group();
  readonly spot = { y: 7.4, z: -15.6 };
  plain = false;
  show(): void {}
  update(): void {}
}
