import { CircleGeometry, Mesh, type Object3D, PlaneGeometry, type ShaderMaterial, SphereGeometry, Vector3, Vector4 } from "three";
import { NO_REFLECTION } from "../world/mirror";
import type { Particles } from "./particles";
import { sheet, WORLDS, worldPicture } from "./sheets";

const BIG = 44;

/** A painted world around the ring: sky and floor. A knife can cut it, so two worlds can share one ring. */
export class Place {
  readonly cut = new Vector4(0, 0, 0, 1);
  private sky: Mesh<SphereGeometry, ShaderMaterial>;
  private floor: Mesh<CircleGeometry, ShaderMaterial>;
  private age = 0;

  constructor(private root: Object3D, readonly world: number, facing: Vector3) {
    this.sky = new Mesh(new SphereGeometry(1, 48, 32), sheet("domain"));
    this.floor = new Mesh(new CircleGeometry(BIG, 64).rotateX(-Math.PI / 2), sheet("floor", WORLDS[world]!.water));
    this.sky.renderOrder = -5;
    this.floor.renderOrder = 1;
    this.sky.frustumCulled = this.floor.frustumCulled = false;
    this.floor.position.y = 0.045;
    this.floor.layers.set(NO_REFLECTION);
    this.sky.material.uniforms.uWorld!.value = worldPicture(world);
    // Each has its own direction, or the second world would turn the first.
    for (const m of [this.sky, this.floor]) {
      m.material.uniforms.uAxis!.value = facing.clone().setY(0).normalize();
      m.material.uniforms.uCut!.value = this.cut;
    }
    root.add(this.sky, this.floor);
  }

  /** `open` is 0 to 1: how much of the sky the ink has uncovered. */
  update(dt: number, lens: Vector3, open: number): void {
    this.age += dt;
    this.sky.position.copy(lens);
    this.sky.scale.setScalar(BIG * 3);
    this.sky.material.uniforms.uK!.value = open;
    this.floor.material.uniforms.uK!.value = Math.min(1, open * 3);
    this.sky.material.uniforms.uT!.value = this.floor.material.uniforms.uT!.value = this.age;
  }

  end(): void {
    for (const m of [this.sky, this.floor]) {
      this.root.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

/** What moves in the air of each world, and how it falls or rises. */
const AIR = [
  { bit: "shard", color: ["#ff3b4a", "#ffffff"], rise: 0.6 }, { bit: "flame", color: ["#ff8a2a", "#ffcf4a"], rise: 2.4 }, { bit: "drop", color: ["#7fe3ff", "#ffffff"], rise: 1 },
  { bit: "bolt", color: ["#7f8bff", "#ffffff"], rise: 0.2 }, { bit: "leaf", color: ["#ffffff", "#ffe9b0"], rise: -0.8 }, { bit: "star", color: ["#b56bff", "#ff5a9d"], rise: 0.4 },
] as const;

/** A domain that stands: its place, a seal under its owner, and something in the air. */
export class Domain {
  private place: Place;
  private seal: Mesh<PlaneGeometry, ShaderMaterial>;
  private age = 0;

  constructor(root: Object3D, private particles: Particles, world: number, facing: Vector3, tint: string, private fresh: boolean) {
    this.place = new Place(root, world, facing);
    this.seal = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), sheet("circle", tint));
    this.seal.renderOrder = 2;
    this.seal.frustumCulled = false;
    root.add(this.seal);
  }

  /** `left` is seconds. In the last three the seal flickers. */
  update(dt: number, lens: Vector3, owner: Vector3, left: number): void {
    this.age += dt;
    this.place.update(dt, lens, this.fresh ? Math.min(1, this.age / 0.7) : 1);
    const u = this.seal.material.uniforms;
    u.uK!.value = Math.min(1, this.age * 1.4);
    u.uT!.value = this.age;
    u.uOut!.value = left < 3 && Math.floor(this.age * 7) % 2 ? 0.25 : 1;
    this.seal.position.copy(owner).setY(0.07);
    this.seal.scale.setScalar(2.1);
    const { bit, color, rise } = AIR[this.place.world]!;
    if (Math.random() < dt * 26) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 11;
      this.particles.burst({ at: new Vector3(Math.sin(a) * r, 0.2 + Math.random() * 3, Math.cos(a) * r), bit, count: 1, color: [...color], speed: 0.5, size: 0.16 + Math.random() * 0.14, gravity: -rise, drag: 1, life: 1.4 });
    }
  }

  end(): void {
    this.place.end();
    this.seal.removeFromParent();
    this.seal.geometry.dispose();
    this.seal.material.dispose();
  }
}
