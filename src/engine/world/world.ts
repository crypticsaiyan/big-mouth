import { DirectionalLight, Group, PointLight, Vector3, type Mesh, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer } from "three";
import { grain } from "../gfx/detail";
import { LEVELS } from "../gfx/pace";
import { matterGlobals } from "../gfx/matter";
import type { Cover } from "./cover";
import type { Fans } from "./crowd";
import { Mirror } from "./mirror";
import { standing } from "./print";
import type { ScreenCard } from "./screen";
import { SIZE, type Size } from "./size";

/** Where announcements appear. */
export interface Screen {
  root: Group;
  /** The middle of the picture, for cameras that want to look at it. */
  spot: { y: number; z: number };
  /** On a phone the announcements sit right over this, so it stays without text behind them. */
  plain: boolean;
  show(card: ScreenCard): void;
  update(dt: number, t: number): void;
}

export interface Sun {
  color: string;
  power: number;
  /** Where the light comes from, seen from the fight. */
  from: [number, number, number];
  softness: number;
}

/** Everything that is not fighting. Each look builds its own place, the fight only knows this. */
export abstract class World {
  readonly root = new Group();
  abstract readonly crowd: Fans;
  abstract readonly screen: Screen;
  /** Things inside the ring that stop bodies. */
  abstract readonly cover: Cover;
  /** The one light that decides what is lit and what is in shadow. */
  readonly sun: DirectionalLight;
  /** One spare light for explosions and glowing weapons, always present so shaders never recompile mid-fight. */
  readonly flash = new PointLight("#ffb347", 0, 30, 1.3);
  protected flashPower = 1.2;
  /** Frames left without houses, floor or crowd, while a power shows another world. */
  veil = 0;
  /** 0 to 1: how far a gate is open, where there is one. */
  gape = 0;
  /** How big the place is right now. */
  size: Size = SIZE;
  private hidden = false;
  private mirror = new Mirror();
  /** Wet or polished floors that show a reflection. Without any, the reflection is only drawn inside another world. */
  protected wet: Object3D[] = [];
  private from: Vector3;

  constructor(readonly scene: Scene, sun: Sun) {
    this.from = new Vector3(...sun.from);
    const light = (this.sun = new DirectionalLight(sun.color, sun.power));
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    const cam = light.shadow.camera;
    cam.left = -13; cam.right = 13; cam.top = 13; cam.bottom = -13; cam.near = 1; cam.far = 50;
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.05;
    light.shadow.radius = sun.softness;
    this.flash.position.set(0, 3, 4);
    scene.add(this.root, light, light.target, this.flash);
    this.center(new Vector3(), new Vector3());
  }

  /** Room for six, or back to the usual size. Looks that cannot grow stay as they are. */
  widen(_on: boolean): void {}

  /** The shadow map only covers part of the ring, so it follows the fight. Whole steps, so edges do not crawl. */
  center(a: Vector3, b: Vector3): void {
    // Somebody too far away to share the map with `a` only pulls it as far as `a` stays inside.
    const k = Math.min(1, 28 / Math.max(0.01, Math.hypot(b.x - a.x, b.z - a.z))) / 2;
    const x = Math.round(a.x + (b.x - a.x) * k), z = Math.round(a.z + (b.z - a.z) * k);
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.from.x, this.from.y, z + this.from.z);
  }

  /** Tells the floor who stands on it: 0 is the boss, 1 the hero. */
  stand(who: 0 | 1, at: Vector3, height: number, half: number): void {
    standing.uStand.value[who]!.set(at.x, at.z, height, half);
  }

  /** Keeps the hero in sight of the lens. */
  carry(hero: Vector3, lens: Vector3, _fighting: boolean, dt: number): void {
    this.cover.clear(lens, hero, dt);
  }

  prepare(camera: PerspectiveCamera, level: number): void {
    this.resize(camera.aspect);
    const shadow = this.sun.shadow, side = LEVELS[level]!.map;
    grain.shadow = (shadow.camera.right - shadow.camera.left) / side;
    if (shadow.mapSize.x === side) return;
    shadow.mapSize.set(side, side);
    shadow.map?.dispose();
    shadow.map = null;
  }

  dispose(): void {
    this.mirror.dispose();
    this.sun.shadow.dispose();
  }

  resize(aspect: number): void {
    this.mirror.resize(aspect);
  }

  /** Call right before the picture is drawn. `ink` are things that must not appear in a wet floor. */
  reflect(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, pace: number, ink?: Object3D[]): void {
    if (!this.wet.length && this.veil <= 0) return;
    this.mirror.render(renderer, scene, camera, ink ? [...this.wet, ...ink] : this.wet, pace);
  }

  /** What only this place does on every frame. */
  protected live(_dt: number, _t: number): void {}

  update(dt: number, t: number): void {
    this.flash.intensity *= Math.exp(-dt * 7);
    // Shaders skip a light that is off.
    if (this.flash.intensity < 0.02) this.flash.intensity = 0;
    this.crowd.update(dt, t);
    this.screen.update(dt, t);
    this.cover.update(dt);
    this.live(dt, t);
    // Only the meshes: a light that vanishes would recompile every shader.
    const hidden = this.veil-- > 0;
    if (hidden !== this.hidden) {
      this.hidden = hidden;
      this.root.traverse((o) => (o as Mesh).isMesh && o.layers.set(hidden ? 5 : 0));
    }
    matterGlobals.uTime.value = t;
  }

  /** Pop of colored light at a point. */
  pop(x: number, y: number, z: number, color: string, power = 60): void {
    this.flash.color.set(color);
    this.flash.position.set(x, y, z);
    this.flash.intensity = power * this.flashPower;
  }
}

export type WorldMaker = (scene: Scene, renderer: WebGLRenderer) => World;
