import { BackSide, CylinderGeometry, Mesh, PlaneGeometry, type Quaternion, Vector3, type Group } from "three";
import type { Sound } from "../audio/sound";
import type { Particles } from "../fx/particles";
import { wordMesh, type WordMesh } from "../fx/popups";
import { sheet } from "../fx/sheets";
import { P } from "../gfx/palette";
import { glow } from "./moves/props";

interface Tools {
  root: Group;
  particles: Particles;
  sound: Sound;
}

/**
 * Three seconds in which everybody can see a big attack coming: a seal on the floor, light around the body, a ball that
 * grows overhead, and the number above it. The other player uses them to break it, answer it or get ready.
 */
export class Omen {
  private seal: Mesh<PlaneGeometry, ReturnType<typeof sheet>>;
  private light: Mesh<CylinderGeometry, ReturnType<typeof sheet>>;
  private ball: ReturnType<typeof glow>;
  private number: WordMesh | null = null;
  private shown = 0;
  private pulse = 0;
  private age = 0;

  constructor(private tools: Tools, private at: () => Vector3, private tint: string) {
    this.seal = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), sheet("circle", tint));
    this.light = new Mesh(new CylinderGeometry(0.8, 1.15, 1, 40, 1, true).translate(0, 0.5, 0), sheet("aura", tint, BackSide));
    this.ball = glow("orb", tint, 0.1);
    this.seal.renderOrder = 2;
    this.light.renderOrder = 4;
    for (const m of [this.seal, this.light]) m.frustumCulled = false;
    tools.root.add(this.seal, this.light, this.ball);
    tools.sound.power("aura");
  }

  /** `left` is seconds. */
  update(dt: number, left: number, lens: Quaternion): void {
    const at = this.at(), { particles, sound, root } = this.tools, count = Math.min(3, Math.max(0, Math.ceil(left))), k = Math.min(1, Math.max(0, 1 - left / 3));
    this.age += dt;
    this.pulse = Math.max(0, this.pulse - dt * 3);
    if (count !== this.shown) {
      this.shown = count;
      this.number?.dispose();
      this.number = count ? wordMesh(String(count), count === 1 ? P.lip : P.bulb) : null;
      if (this.number) root.add(this.number.root);
      this.pulse = 1;
      if (count) sound.warn();
      else sound.power("charge");
      particles.ring(at.clone().setY(at.y + 0.08), 2.6 + (3 - count) * 0.6, this.tint, 0.45);
    }
    for (const m of [this.seal, this.light]) {
      m.position.copy(at);
      m.material.uniforms.uK!.value = Math.min(1, this.age * 2);
      m.material.uniforms.uT!.value = this.age;
      m.material.uniforms.uOut!.value = Math.min(1, this.age * 4);
    }
    this.seal.position.y = 0.07;
    this.seal.scale.setScalar(1.7 + k * 0.7 + this.pulse * 0.2);
    this.light.scale.set(1.2 + this.pulse * 0.25, 2.6 + k * 1.6, 1.2 + this.pulse * 0.25);
    this.ball.position.set(at.x, at.y + 2.75 + k * 0.3, at.z);
    this.ball.scale.setScalar(0.25 + k * 0.75 + this.pulse * 0.14);
    if (this.number) {
      this.number.root.position.set(at.x, at.y + 3.9 + k * 0.5, at.z);
      this.number.root.quaternion.copy(lens);
      this.number.root.scale.setScalar(1.05 + this.pulse * 0.6);
    }
    // Everything loose is pulled in.
    if (Math.random() < dt * (16 + k * 40)) {
      const a = Math.random() * 6.283, far = 2 + Math.random() * 1.4, from = new Vector3(at.x + Math.sin(a) * far, at.y + Math.random() * 2.2, at.z + Math.cos(a) * far);
      particles.burst({ at: from, bit: "star", count: 1, color: [this.tint, "#ffffff"], speed: 0.1, toward: this.ball.position.clone().sub(from).multiplyScalar(2.4), spread: 0.1, size: 0.24, gravity: 0, life: 0.4 });
    }
  }

  end(): void {
    this.number?.dispose();
    for (const m of [this.seal, this.light, this.ball]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
