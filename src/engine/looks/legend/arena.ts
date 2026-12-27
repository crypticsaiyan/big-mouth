import {
  Color, DirectionalLight, DoubleSide, EquirectangularReflectionMapping, Euler, FogExp2, InstancedMesh, LinearFilter, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, PMREMGenerator, PointLight, Quaternion, SRGBColorSpace, TextureLoader, Vector3, type BufferGeometry, type DataTexture, type Material, type Scene, type Texture, type WebGLRenderer,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { loadClay, pieces, type Clay } from "../../gfx/clay";
import { matter } from "../../gfx/matter";
import { noise3 } from "../../gfx/sculpt";
import { picture } from "../../gfx/textures";
import { around } from "../../world/around";
import { corners, Cover } from "../../world/cover";
import { Crowd } from "../../world/crowd";
import { World, type WorldMaker } from "../../world/world";
import { asset } from "../look";
import { Fires } from "./fire";
import { ground } from "./ground";
import { arcade, masonry, terrace } from "./masonry";
import { Mist } from "./mist";
import { VaporScreen } from "./screen";

const WALL = 21;
const RIM = 35;
/** Bays near the gate stay open so the gatehouse fits. */
const nearGate = (i: number, count: number, half: number) => Math.abs(MathUtils.euclideanModulo((i / count) * Math.PI * 2, Math.PI * 2) - Math.PI) < half;

interface Finds {
  ruins: Clay;
  statue: Clay;
  sky: Texture;
  light: DataTexture;
}

/** Fetches the ruins, then hands out a way to build them. */
export async function findRuins(): Promise<WorldMaker> {
  const [ruins, statue, sky, light] = await Promise.all([
    loadClay("ruins"), loadClay("statue"), new TextureLoader().loadAsync(asset("sky", "webp")), new HDRLoader().loadAsync(asset("sky", "hdr")),
  ]);
  sky.mapping = light.mapping = EquirectangularReflectionMapping;
  sky.colorSpace = SRGBColorSpace;
  sky.minFilter = LinearFilter;
  sky.generateMipmaps = false;
  return (scene, renderer) => new Ruins(scene, renderer, { ruins, statue, sky, light });
}

/** A drowned colosseum at dusk, its gate, its fires and the people who came to watch. */
class Ruins extends World {
  readonly crowd = new Crowd({
    rows: 9, r: WALL + 2.4, step: 1.32, y: 5.6, rise: 0.86, gap: 1.18, size: 1.75, shine: 0.08, torches: true, tint: [0.7, 0.68, 0.64], far: [0.022, 0.023, 0.026, 0.0135],
    gate: (a, row) => row < 5 && Math.abs(MathUtils.euclideanModulo(a, Math.PI * 2) - Math.PI) < 0.3,
  });
  readonly screen = new VaporScreen();
  /** Cold fill from the left behind the camera, so faces and armor stay readable. */
  private key = new DirectionalLight("#dfe6ee", 1.9);
  /** A soft light that stays between the lens and the hero, so the player's own back is never a black shape. */
  private lantern = new PointLight("#ffd9a8", 0, 11, 1.6);
  private mist = new Mist();
  private fires: Fires;
  readonly cover: Cover;
  private grille: Mesh;
  private gapeNow = 0;
  private flags: Mesh[] = [];

  constructor(scene: Scene, renderer: WebGLRenderer, finds: Finds) {
    // Low sun from the break in the clouds: gold edges and long shadows that fall toward the player.
    super(scene, { color: "#ffd9ac", power: 3.3, from: [-6.5, 10.5, -12.5], softness: 3 });
    this.flashPower = 2.2;
    this.heaven(renderer, finds);
    canvasLost(renderer, () => this.heaven(renderer, finds));
    scene.fog = new FogExp2(new Color("#7d8288").multiplyScalar(0.5), 0.017);
    this.key.position.set(-9, 13, 14);
    scene.add(this.key);
    const kit = pieces(finds.ruins);
    this.walls();
    this.fires = this.ruins(kit);
    this.cover = new Cover(corners(() => ({ shape: kit.get("stump")!, paint: () => matter({ stone: true, transparent: true }) })));
    this.grille = this.gate(kit, finds.statue);
    this.root.add(this.lantern, this.cover.root, ground(WALL + 1), this.crowd.root, this.mist.root, this.fires.root, this.screen.root);
  }

  /** The sky is also the main light: every surface reflects it. */
  private heaven(renderer: WebGLRenderer, { sky, light }: Finds): void {
    this.scene.background = sky;
    this.scene.backgroundIntensity = 0.95;
    const pmrem = new PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromEquirectangular(light).texture;
    pmrem.dispose();
  }

  private add(g: BufferGeometry, m: Material, shadow = false): Mesh {
    const mesh = new Mesh(g, m);
    mesh.receiveShadow = true;
    mesh.castShadow = shadow;
    this.root.add(mesh);
    return mesh;
  }

  private walls() {
    const stone = masonry();
    this.add(arcade({ radius: WALL, base: 0, count: 34, open: [1.05, 3.5], depth: 1.7, top: (i) => (nearGate(i, 34, 0.32) ? null : [5.2, 5.2]) }), stone);
    // Darkness behind the lower arches, a ledge over them, then the rows of seats.
    this.add(terrace([[WALL + 1.75, 5.2], [WALL + 1.75, 0]], 64, 0.1), stone);
    this.add(terrace([[WALL + 0.2, 5.15], [WALL - 0.35, 5.25], [WALL - 0.35, 5.6], [WALL + 0.1, 5.7], [WALL + 0.1, 6.5], [WALL + 0.55, 6.5], [WALL + 0.55, 5.7], [WALL + 1.6, 5.7]], 96), stone);
    const steps: [number, number][] = [[WALL + 1.6, 5.4]];
    for (let i = 0; i < 9; i++) steps.push([WALL + 1.6 + i * 1.32, 5.7 + i * 0.86], [WALL + 2.92 + i * 1.32, 5.7 + i * 0.86]);
    steps.push([RIM + 0.6, 13.4]);
    this.add(terrace(steps, 72, 0.7), stone);
    // The upper gallery has mostly fallen. Taller at the sides, lowest over the gate where the sky breaks open.
    const count = 40;
    const height = (i: number) => {
      const a = MathUtils.euclideanModulo(i, count) / count;
      const side = Math.sin(a * Math.PI * 2) ** 2;
      const n = noise3(i * 0.9, 3.1, 7.7);
      return n < 0.22 ? 1.2 + n * 4 : 5.6 + side * 4.2 + (n - 0.5) * 4.5;
    };
    this.add(arcade({ radius: RIM, base: 12.6, count, open: [1.75, 5.4], depth: 1.9, top: (i) => [height(i), height(i + 1)] }), stone);
    this.add(arcade({ radius: RIM, base: 20.6, count, open: [1.6, 4.2], depth: 1.5, top: (i) => (height(i) > 9.2 && height(i + 1) > 8.4 ? [height(i) - 4.6, height(i + 1) - 4.4] : null) }), stone);
  }

  private ruins(kit: Map<string, BufferGeometry>): Fires {
    const rock = matter({ stone: true });
    const iron = matter({ grain: 1.1 });
    const place = (name: string, spots: [angle: number, r: number, turn: number, size: number, y?: number, tilt?: number][], m: Material = rock) => {
      const mesh = new InstancedMesh(kit.get(name)!, m, spots.length);
      spots.forEach(([a, r, turn, size, y = 0, tilt = 0], i) => mesh.setMatrixAt(i, new Matrix4().compose(around(a, r, y), new Quaternion().setFromEuler(new Euler(tilt, turn, tilt * 0.7)), new Vector3(size, size, size))));
      mesh.castShadow = mesh.receiveShadow = true;
      this.root.add(mesh);
    };
    place("column", [[2.42, 19.1, 0.2, 1.05], [-2.42, 19.1, 1.2, 1.05], [1.42, 19.4, 0, 1.05], [-1.02, 19.4, 2, 1.05]]);
    place("broken", [[1.92, 19, 0.6, 1.05], [-1.42, 19.2, 2.5, 1.05], [0.98, 19.4, 1.4, 1.05]]);
    place("stump", [[-1.92, 18.6, 0.6, 1.05], [0.5, 19.4, 2, 1.05], [-0.5, 19.4, 0, 1.05]]);
    place("drum", [[-1.78, 17, 0.7, 0.95, -0.12], [1.66, 17.3, 2.4, 0.95, -0.12], [2.62, 17.6, 1.1, 0.8, -0.1]]);
    place("block", [[-1.6, 16.2, 0.4, 1, 0.3, 0.2], [-1.95, 17.7, 2, 1.2, 0.35, -0.3], [1.86, 16.4, 1, 0.9, 0.25, 0.25], [1.5, 18.5, 2.2, 1.3, 0.4, 0.1], [2.3, 18.8, 0.3, 0.9, 0.2, 0.3], [-2.75, 19, 1.3, 0.8, 0.2, -0.2], [-1.25, 18.6, 3, 1.1, 0.35, 0.3]]);
    place("slab", [[-2.12, 16.6, 0.9, 1, 0.14, 0.12], [1.3, 16.8, 1.7, 1.1, 0.16, -0.1], [2.05, 18, 0.2, 0.9, 0.12, 0.2]]);
    const small: Parameters<typeof place>[1] = [];
    for (let i = 0; i < 46; i++) small.push([i * 2.399, 15 + ((i * 0.618) % 1) * 5, i * 1.7, 0.14 + ((i * 0.37) % 1) * 0.36, 0.04, i]);
    place("boulder", small);

    const bowls: [number, number, number][] = [[2.62, 18.9, 1.15], [-2.62, 18.9, 1.15], [1.75, 19, 1.15], [-1.7, 19, 1.15], [0.85, 19.2, 1.15], [-0.85, 19.2, 1.15]];
    place("brazier", bowls.map(([a, r, s]) => [a, r, a, s]), iron);
    const torches = Array.from({ length: 16 }, (_, i) => ((i + 0.5) / 16) * Math.PI * 2).filter((a) => Math.abs(a - Math.PI) > 0.3);
    return new Fires(
      [...bowls.map(([a, r, s]) => ({ at: around(a, r, 1.75 * s), size: 1.25 * s })), ...torches.map((a) => ({ at: around(a, WALL - 0.45, 3.9), size: 0.7 })), ...torches.map((a) => ({ at: around(a + 0.17, WALL + 9.4, 11.6), size: 0.75 }))],
      [0, 1, 2, 3],
    );
  }

  private gate(kit: Map<string, BufferGeometry>, statue: Clay): Mesh {
    const rock = matter({ stone: true, grain: 0.3 });
    const house = this.add(kit.get("gate")!, rock, true);
    house.position.set(0, 0, -WALL + 0.4);
    const dark = this.add(terrace([[3.6, 10], [3.6, 0]], 12, 0.02), new MeshBasicMaterial({ color: "#040506" }));
    dark.position.set(0, 0, -WALL - 4.2);
    dark.scale.set(1.2, 1, 0.4);
    const bars = this.add(kit.get("grille")!, matter({ grain: 1.2 }));
    bars.position.set(0, 0, -WALL + 0.5);
    const kings = new MeshStandardMaterial({ map: picture("statue"), normalMap: picture("statue_n", true), roughness: 0.85, metalness: 0, color: "#d8d2c6" });
    const body = statue.parts[0]!.geometry;
    for (const side of [-1, 1]) {
      const king = this.add(body, kings, true);
      king.scale.setScalar(8.6);
      king.position.set(side * 10.4, 0, -WALL + 3.6);
      king.rotation.y = -side * 0.35;
    }
    // Torn banners on the gatehouse and along the wall.
    const cloth = new MeshStandardMaterial({ map: picture("banner", false, true), alphaTest: 0.5, side: DoubleSide, roughness: 0.95, color: "#c9b8b0" });
    const drape = new PlaneGeometry(1, 1, 8, 12).translate(0, -0.5, 0);
    const p = drape.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.cos(p.getX(i) * 14) * 0.04 * -p.getY(i) - p.getY(i) * 0.06);
    drape.computeVertexNormals();
    const spots: [x: number, y: number, z: number, turn: number, w: number, h: number][] = [[-6.6, 13.6, -WALL + 2.5, 0, 2.1, 6.6], [6.6, 13.6, -WALL + 2.5, 0, 2.1, 6.6]];
    for (const a of [0.9, 1.35, 1.8, -0.9, -1.35, -1.8]) spots.push([Math.sin(a) * (WALL - 0.45), 5.3, Math.cos(a) * (WALL - 0.45), a + Math.PI, 1.3, 3.6]);
    for (const [x, y, z, turn, w, h] of spots) {
      const flag = this.add(drape, cloth);
      flag.position.set(x, y, z);
      flag.rotation.y = turn;
      flag.scale.set(w, h, h * 0.5);
      this.flags.push(flag);
    }
    return bars;
  }

  carry(hero: Vector3, lens: Vector3, fighting: boolean, dt: number): void {
    super.carry(hero, lens, fighting, dt);
    this.lantern.intensity = fighting ? 16 : 0;
    this.lantern.position.lerpVectors(hero, lens, 0.42).setY(hero.y + 2.9);
  }

  protected live(dt: number, t: number): void {
    this.gapeNow += (this.gape - this.gapeNow) * Math.min(1, dt * 2.2);
    this.grille.position.y = this.gapeNow * 5.2;
    this.flags.forEach((f, i) => (f.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.025));
    this.mist.update(t);
    this.fires.update(t);
  }
}

/** Laptops drop the GPU context on sleep. Light baked from the sky must be made again. */
function canvasLost(renderer: WebGLRenderer, again: () => void): void {
  renderer.domElement.addEventListener("webglcontextrestored", again);
}
