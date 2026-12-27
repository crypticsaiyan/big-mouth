import { Vector3 } from "three";
import { FIST, FISTS, FROM_ABOVE, itemOf, type Item } from "../../shared/items";
import type { Recipe } from "../../shared/recipe";
import { sightOf, type Target } from "./aim";
import type { CameraMan } from "./camera";
import type { HudStore } from "./state";
import { Blows } from "./weapons/blows";
import type { BuiltWeapon } from "./weapons/builder";
import { Things, type Holder, type Thing } from "./weapons/things";
import type { Cover } from "./world/cover";

interface Bout {
  hero: Holder & { squared: number };
  cam: CameraMan;
  cover: Cover;
  hud: HudStore;
  live(): boolean;
  boss(): Target;
  /** Something arrived. `share` is the part of the whole word it was worth, `last` when nothing more comes. */
  hit(id: string, share: number, at: Vector3, last: boolean): void;
  punched(step: number, at: Vector3): void;
  note(text: string, at: Vector3): void;
}

/** The same things as in a match, against a giant: pick up, aim, use. A boss has no hands for a sword, so nobody steals. */
export class SoloHands {
  readonly things: Things;
  private blows: Blows;
  private wait = 0;
  private combo = 0;
  private rested = 9;
  private down = false;
  private tapped = 0;
  private wings: { id: string; item: Item; left: number } | null = null;
  private worth = new Map<string, number>();
  private ends: { thing: Thing; left: number }[] = [];

  constructor(stage: ConstructorParameters<typeof Blows>[0], private bout: Bout) {
    this.things = new Things(stage);
    this.blows = new Blows(stage, this.things);
  }

  /** `amount` is what the word is worth against this boss. */
  drop(id: string, recipe: Recipe, item: Item, model: BuiltWeapon, amount: number): void {
    const { hero, cover } = this.bout, { at } = hero.runner, to = this.point().at, way = new Vector3(to.x - at.x, 0, to.z - at.z), far = way.length();
    const spot = at.clone().addScaledVector(way.normalize(), Math.min(2, Math.max(1, far - 3))).setY(0);
    cover.block(spot, 0.7);
    this.worth.set(id, amount);
    this.things.drop(id, recipe, item, model, spot);
  }
  soar(id: string, recipe: Recipe): void {
    const item = itemOf(recipe, 1)!;
    this.wings = { id, item, left: item.uses };
  }

  clear(): void {
    this.blows.clear();
    this.things.clear();
    this.ends = [];
    this.wings = null;
    this.down = false;
    this.tapped = 0;
    this.bout.hud.set({ held: null, near: null });
  }

  pull(down: boolean): void {
    this.down = down;
    if (down) this.tapped = 0.22;
  }
  grab(): void {
    const { hero } = this.bout, thing = this.things.near(hero.runner.at);
    if (thing) this.things.give(thing, hero);
    else this.use(true);
  }

  /** Where the hands point: at the crosshair, or at the boss while the camera is locked on. */
  point(tolerance = 0): { at: Vector3; hit: boolean } {
    const { cam, hero, cover } = this.bout, boss = this.bout.boss();
    if (!cam.locked) {
      const sight = sightOf(cam, hero.runner.at, [{ ...boss, wide: boss.wide + tolerance }], cover);
      return { at: sight.at, hit: sight.on === 0 };
    }
    const at = boss.at.clone().setY(boss.tall * 0.55), from = hero.runner.at.clone().setY(hero.runner.at.y + 1.3), open = cover.stops(from, at);
    return open < 1 ? { at: from.lerp(at, open), hit: false } : { at, hit: true };
  }

  private use(dive = false): void {
    const { bout, things, blows } = this, { hero } = bout, { runner } = hero, boss = bout.boss(), thing = things.held(hero), { wings } = this;
    if (!bout.live() || this.wait > 0 || hero.occupied || runner.stun > 0 || runner.busy) return;
    this.tapped = 0;
    const above = runner.flying ? FROM_ABOVE : 1, reachable = (at: Vector3, reach: number) => Math.hypot(boss.at.x - at.x, boss.at.z - at.z) < reach + boss.wide;
    const faced = (to: Vector3, reach: number) => reachable(runner.at, reach) && (to.x - runner.at.x) * (boss.at.x - runner.at.x) + (to.z - runner.at.z) * (boss.at.z - runner.at.z) > 0;
    if (wings && wings.left > 0 && runner.flying && runner.at.y > 0.5 && (dive || !thing || thing.item.grip === "melee")) {
      const aim = this.point(), way = (aim.hit ? boss.at.clone() : aim.at).setY(0).sub(runner.at).setY(0), far = way.length();
      // Down beside a giant, not into it.
      if (aim.hit) way.setLength(Math.max(0.5, far - boss.wide - 0.5));
      const to = way.clampLength(0, 11).add(runner.at).setY(0);
      this.wait = wings.item.pace;
      const last = --wings.left === 0;
      blows.dive(hero, to, wings.item.reach, true, () => this.live() && reachable(to, wings.item.reach) && bout.hit(wings.id, 1 / wings.item.uses, boss.at.clone().setY(boss.tall * 0.4), last));
      return;
    }
    if (dive) return;
    hero.squared = 0.45;
    if (!thing) {
      const to = this.point().at, step = this.rested > FIST.rest ? 0 : (this.combo + 1) % FISTS.length, way = new Vector3(to.x - runner.at.x, 0, to.z - runner.at.z).normalize();
      this.combo = step;
      this.wait = FISTS[step]!.pace;
      this.rested = -this.wait;
      if (!runner.airborne && !reachable(runner.at, 0.8)) runner.lunge(way.x * 5.5, way.z * 5.5);
      blows.punch(hero, to, step, () => this.live() && faced(to, FIST.reach) && bout.punched(step, boss.at.clone().addScaledVector(way, -boss.wide * 0.8).setY(runner.at.y + 1.2)));
      return;
    }
    const { item, id } = thing, shot = this.point(item.wide), share = (item.each / this.worth.get(id)!) * above, last = ++thing.used >= item.uses;
    if (thing.used > item.uses) return;
    this.wait = item.pace;
    if (last) this.ends.push({ thing, left: 0.42 });
    const land = (at: Vector3) => this.live() && bout.hit(id, share, at, last);
    if (item.grip === "melee") {
      this.combo = this.rested > 0.9 ? 0 : this.combo + 1;
      this.rested = -item.pace;
      const way = new Vector3(shot.at.x - runner.at.x, 0, shot.at.z - runner.at.z).normalize();
      if (!runner.airborne && !reachable(runner.at, 1)) runner.lunge(way.x * 6.5, way.z * 6.5);
      blows.swing(hero, thing, this.combo, shot.at, () => faced(shot.at, item.reach) && land(boss.at.clone().addScaledVector(way, -boss.wide * 0.8).setY(runner.at.y + 1.5)));
    } else if (item.grip === "rocket") blows.rocket(thing, shot.at.clone().setY(Math.max(0.15, shot.at.y)), (at) => reachable(at, item.reach) && land(at));
    else blows.shot(thing, shot.at, () => shot.hit && runner.at.distanceTo(boss.at) < item.reach + boss.wide && land(shot.at));
  }
  /** What is in the hand, as the copies of the hero need it. */
  get held() {
    return this.things.held(this.bout.hero)?.model.root;
  }
  private live = () => this.bout.live();

  update(dt: number, t: number): void {
    const { things, bout } = this, { hero, hud, cam } = bout;
    this.blows.update(dt);
    this.wait = Math.max(0, this.wait - dt);
    this.tapped = Math.max(0, this.tapped - dt);
    this.rested += dt;
    hero.squared = Math.max(0, hero.squared - dt);
    this.ends = this.ends.filter((e) => {
      if ((e.left -= dt) > 0) return true;
      if (things.all.has(e.thing.id)) {
        bout.note(e.thing.item.grip === "melee" ? "Broken" : "Empty", e.thing.model.root.getWorldPosition(new Vector3()).add(new Vector3(0, 0.9, 0)));
        things.remove(e.thing, "break");
      }
      return false;
    });
    if (bout.live()) {
      const floor = things.held(hero) || hero.occupied ? null : things.near(hero.runner.at);
      if (floor) things.give(floor, hero);
      if (this.down || this.tapped > 0) this.use();
    }
    things.update(dt, t, cam.camera.position);
    const held = things.held(hero), near = held && things.near(hero.runner.at), { wings } = this;
    const now = held ? { name: held.recipe.name, left: Math.max(0, held.item.uses - held.used), uses: held.item.uses, grip: held.item.grip } : wings && wings.left > 0 && hero.runner.flying ? { name: "Dive", left: wings.left, uses: wings.item.uses, grip: "wings" as const } : null;
    const old = hud.get().held;
    if (now?.name !== old?.name || now?.left !== old?.left) hud.set({ held: now });
    if ((near?.recipe.name ?? null) !== hud.get().near) hud.set({ near: near?.recipe.name ?? null });
  }
}
