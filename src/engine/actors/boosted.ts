import { Group, type Object3D, Vector3 } from "three";
import { BOOST, product, boostShare, type Boost } from "../../../shared/boosts";
import type { Recipe } from "../../../shared/recipe";
import { COSTUMES, type Costume } from "../fx/costumes";
import type { Particles } from "../fx/particles";
import { buildWeapon } from "../weapons/builder";
import type { Hero } from "./hero";
import type { Runner } from "./runner";

interface Live {
  left: number;
  age: number;
  costume: Costume | null;
  /** The thing the forge built for it floats along. */
  thing: ReturnType<typeof buildWeapon> | null;
}
/** A boost as the health plate shows it. */
export interface Chip {
  kind: Boost;
  id: number;
  title: string;
  seconds: number;
  color: string;
}

const EMPTY: readonly Vector3[] = [];
const HANGS = /balloon|umbrella|parachute|kite|helicopter|propeller|drone|bird/i, CARRIES = /carpet|board|cloud|broom|saucer|ufo|surf|rug|bed|disc/i;

/** Everything that makes one fighter stronger right now: the numbers, how long they last, and how it looks. */
export class Boosted {
  private on = new Map<Boost, Live>();
  private ids = 0;
  private bulk = 1;
  chips: Chip[] = [];
  /** Auras and floating things of this fighter. The copies wear them as well. */
  private worn = new Group();
  /** What this fighter looks at, and what else hangs on it. Set by whoever knows. */
  focus = new Vector3();
  things: () => Object3D[] = () => [];
  /** Does this browser move the fighter? */
  moves = true;
  /** Which body somebody without a crosshair believes in: -1 is the real one. It changes with every cloud of smoke. */
  private belief = -1;
  private doubt = 0;

  constructor(private hero: Hero, private runner: Runner, private stage: { root: Object3D; particles: Particles }, private changed: () => void) {
    stage.root.add(this.worn);
  }

  get kinds(): readonly Boost[] {
    return [...this.on.keys()];
  }
  has = (kind: Boost): boolean => this.on.has(kind);
  get deals(): number {
    return product(this.on.keys(), "deals");
  }
  get takes(): number {
    return product(this.on.keys(), "takes");
  }
  get drinks(): number {
    return boostShare(this.on.keys(), "drinks");
  }
  get stings(): number {
    return boostShare(this.on.keys(), "stings");
  }
  get run(): number {
    return product(this.on.keys(), "run");
  }
  /** How much bigger than usual the body is, on its way to where it should be. */
  get size(): number {
    return this.bulk;
  }
  /** Meters an attack may miss by and still hit this body. */
  get wide(): number {
    return (this.bulk - 1) * 0.75;
  }
  /** Where the copies stand, for whoever aims at the wrong one. */
  get decoys(): readonly Vector3[] {
    return this.on.get("clones")?.costume?.spots ?? EMPTY;
  }
  /** Somebody hit copy number `i`. True when there was one. */
  pop = (i: number): boolean => this.on.get("clones")?.costume?.pop?.(i) ?? false;
  /** Everybody who could be the real one, the real one first. */
  get bodies(): Vector3[] {
    return [this.runner.at, ...this.decoys.filter((d) => d.y > -9)];
  }
  /** The middle of them: all that an honest camera may know. */
  get middle(): Vector3 {
    return this.center(new Vector3());
  }
  center(out: Vector3): Vector3 {
    out.copy(this.runner.at);
    let count = 1;
    for (const spot of this.decoys) if (spot.y > -9) {
      out.add(spot);
      count++;
    }
    return out.divideScalar(count);
  }
  /** The body that a boss or the practice bot goes for. `copy` is its number, or -1. */
  get guess(): { at: Vector3; copy: number } {
    const at = this.decoys[this.belief];
    return at && at.y > -9 ? { at, copy: this.belief } : { at: this.runner.at, copy: -1 };
  }
  /** Effects of this fighter go through here, so that they show on every copy. */
  get particles(): Particles {
    return this.on.get("clones")?.costume?.fan ?? this.stage.particles;
  }

  give(recipe: Recipe, seconds: number): void {
    const kind = recipe.boost!;
    if (!seconds) return;
    this.end(kind);
    const { hero, runner, stage } = this, all = (): Particles => (kind === "clones" ? stage.particles : this.particles);
    const costume = COSTUMES[kind]?.({ hero, runner, name: recipe.name, color: BOOST[kind].color, get particles() { return all(); }, root: kind === "clones" ? stage.root : this.worn, focus: () => this.focus, things: () => [this.worn, ...this.things()], moves: () => this.moves }) ?? null;
    let thing: Live["thing"] = null;
    if (recipe.parts.length) {
      thing = buildWeapon(recipe);
      thing.fuse();
      this.worn.add(thing.root);
    }
    this.on.set(kind, { left: seconds, age: 0, costume, thing });
    this.chips = [...this.chips, { kind, id: ++this.ids, title: BOOST[kind].title, seconds, color: BOOST[kind].color }];
    if (kind !== "clones") this.on.get("clones")?.costume?.refresh?.();
    this.changed();
  }

  end(kind: Boost): void {
    const b = this.on.get(kind);
    if (!b) return;
    b.costume?.end();
    b.thing?.dispose();
    this.on.delete(kind);
    if (kind !== "clones") this.on.get("clones")?.costume?.refresh?.();
    this.chips = this.chips.filter((c) => c.kind !== kind);
    this.changed();
  }

  clear(): void {
    for (const kind of this.on.keys()) this.end(kind);
    this.bulk = 1;
    this.runner.flying = false;
    this.runner.spring = 1;
    this.runner.warps = false;
  }

  update(dt: number, t: number): void {
    const { runner, hero } = this;
    if ((this.doubt -= dt) <= 0) {
      this.doubt = 1.3;
      this.belief = Math.floor(Math.random() * (this.decoys.length + 1)) - 1;
    }
    for (const [kind, b] of this.on) if ((b.left -= dt) <= 0) this.end(kind);
    const goal = product(this.on.keys(), "size");
    this.bulk += (goal - this.bulk) * (1 - Math.exp(-dt * 9));
    runner.flying = this.has("fly");
    runner.spring = product(this.on.keys(), "spring");
    runner.warps = this.has("blink");
    hero.flying = runner.flying;
    for (const [kind, b] of this.on) {
      b.age += dt;
      // Pops on, shrinks away.
      const k = Math.min(1, b.age / 0.22) * Math.min(1, b.left / 0.3);
      b.costume?.update(dt, t, k * (1 + 0.35 * Math.sin(Math.min(1, b.age / 0.35) * Math.PI)));
      if (b.thing) this.carry(b.thing.root, kind, runner.at, t, k);
    }
  }

  private carry(thing: Group, kind: Boost, at: Vector3, t: number, k: number): void {
    const name = thing.name, over = kind === "fly" && HANGS.test(name), under = kind === "fly" && !over && CARRIES.test(name), { heading } = this.runner;
    if (over) thing.position.set(at.x, at.y + 2.75 + Math.sin(t * 2) * 0.05, at.z);
    else if (under) thing.position.set(at.x, at.y + 0.05, at.z);
    else {
      const a = t * 1.9;
      thing.position.set(at.x + Math.sin(a) * 0.95, at.y + 1.5 + Math.sin(t * 3) * 0.12, at.z + Math.cos(a) * 0.95);
    }
    thing.rotation.set(0, over || under ? heading : t * 2, 0);
    thing.scale.setScalar(Math.max(0.001, (over ? 1.5 : under ? 1.7 : 0.5) * k));
  }
}
