import { Group, type Mesh, type Scene, type ShaderMaterial } from "three";
import { buildings, type House } from "./buildings";
import { corners, Cover } from "../../world/cover";
import { Crowd, STREET } from "../../world/crowd";
import { furniture, Railway } from "./furniture";
import { heaven } from "./heaven";
import { EchoScreen } from "../../world/screen";
import { houseOfScreen } from "./screenHouse";
import { signs } from "./signs";
import { street } from "./street";
import { machines, taxi } from "./wrecks";
import { World } from "../../world/world";

const DEG = Math.PI / 180;
/** Angles go around the crossing, 0 is south. The big screen stands at 180, streets leave at 45, 135, 225 and 315. */
const HOUSES: House[] = [
  { front: "ramen", angle: 78 * DEG, r: 35 }, { front: "flats", angle: 101 * DEG, r: 35, up: 2 },
  { front: "arcade", angle: -78 * DEG, r: 35 }, { front: "ramen", angle: -101 * DEG, r: 35, scale: 1.05 },
  { front: "flats", angle: 11 * DEG, r: 36, up: 1 }, { front: "arcade", angle: -11 * DEG, r: 36, scale: 1.1 },
  { front: "ramen", angle: 32 * DEG, r: 42 }, { front: "flats", angle: -32 * DEG, r: 42, up: 2 },
  { front: "arcade", angle: 60 * DEG, r: 41 }, { front: "office", angle: -58 * DEG, r: 44, up: 1 },
  { front: "arcade", angle: 121 * DEG, r: 39, turn: -0.12 }, { front: "flats", angle: -121 * DEG, r: 39, up: 1, turn: 0.12 },
  // Towers of the second row.
  { front: "office", angle: 90 * DEG, r: 58, up: 2 }, { front: "office", angle: -88 * DEG, r: 58, up: 3 }, { front: "office", angle: 0, r: 60, up: 2 },
  { front: "office", angle: 22 * DEG, r: 66, up: 3 }, { front: "office", angle: -24 * DEG, r: 64, up: 2 }, { front: "office", angle: 118 * DEG, r: 62, up: 3 },
  { front: "office", angle: -116 * DEG, r: 60, up: 2 }, { front: "office", angle: 66 * DEG, r: 66, up: 3 }, { front: "office", angle: -68 * DEG, r: 70, up: 4 },
  { front: "flats", angle: 152 * DEG, r: 60, up: 3, scale: 1.3 }, { front: "office", angle: -153 * DEG, r: 58, up: 2 },
];

/** A city crossing after the rain, its neon, its trains and the people who came to film the fight. */
export class City extends World {
  readonly crowd = new Crowd(STREET);
  readonly screen = new EchoScreen();
  readonly cover: Cover;
  private railway = new Railway();
  private sky: Mesh = heaven();

  constructor(scene: Scene) {
    // The low evening sun. A drawing needs exactly one light.
    super(scene, { color: "#ffd2b0", power: 1.15, from: [13, 17, 11], softness: 1 });
    const shapes = [taxi(), machines()];
    this.cover = new Cover(corners((i) => ({ shape: shapes[i % 2]!, reach: i % 2 ? 0 : 0.95 })));
    const { meshes, roofs } = buildings(HOUSES);
    const floor = street(150);
    this.wet = [floor];
    this.screen.root.add(houseOfScreen());
    this.root.add(this.sky, floor, ...meshes, furniture(roofs), this.railway.root, this.boards(), this.crowd.root, this.screen.root, this.cover.root);
  }

  private boards(): Group {
    const at = (which: number, angle: number, r: number, y: number, size: number, turn = 0) => ({ which, x: Math.sin(angle * DEG) * r, z: Math.cos(angle * DEG) * r, y, size, turn: (angle + 180 + turn) * DEG });
    return signs([
      at(0, 89.5, 33.6, 15, 9, 0), at(1, -89.5, 33.6, 14, 9, 0), at(2, 0, 34.6, 15, 9), at(4, 113, 34.4, 13, 8), at(3, -112, 34.6, 12, 8),
      at(6, 78, 35.6, 22.6, 12), at(5, -101, 35.6, 23.6, 12), at(7, 90, 57, 50, 20), at(7, -24, 63, 54, 20), at(5, 22, 65, 52, 18), at(6, -116, 59, 56, 18), at(7, 118, 61, 70, 20),
      at(2, 45, 40, 14, 9, 30), at(0, -45, 40, 14, 9, -30), at(1, 131, 41, 13, 8, -25), at(3, -131, 41, 13, 8, 25),
    ]);
  }

  protected live(_dt: number, t: number): void {
    this.railway.update(t);
    (this.sky.material as ShaderMaterial).uniforms.uTime!.value = t;
  }
}
