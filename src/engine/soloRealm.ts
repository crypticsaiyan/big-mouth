import type { Vector3 } from "three";
import { isDomain, LAWS, REALM, worldOf, type Law } from "../../shared/realm";
import type { Recipe } from "../../shared/recipe";
import { Turf } from "./fx/turf";

/** A boss hits rarely but hard, so its blows count for less against the walls. */
const SOFT = 0.5;

/** The domain of the player in a boss fight. The rules are the same as in a match, only that no server keeps them. */
export class SoloRealm {
  private on: { id: string; world: number; name: string; left: number; hurt: number } | null = null;
  private turf: Turf;
  private ids = 0;
  private beat = 0;

  constructor(s: ConstructorParameters<typeof Turf>[0]) {
    this.turf = new Turf(s);
  }

  private get law(): Law | null {
    return this.on && LAWS[this.on.world]!;
  }
  get deals(): number {
    return this.law ? (this.law.deals ?? REALM.deals) : 1;
  }
  get fists(): number {
    return this.law?.fists ?? 1;
  }
  get cost(): number {
    return this.law ? (this.law.cost ?? REALM.cost) : 1;
  }
  get takes(): number {
    return this.on ? REALM.takes : 1;
  }
  /** Multiplies how fast the boss moves. Bosses pay nothing for words, so fear goes into their legs. */
  get drag(): number {
    return this.law ? (this.law.pace ?? (this.law.tax ? 0.6 : REALM.pace)) : 1;
  }

  open(recipe: Recipe): void {
    if (isDomain(recipe)) this.on = { id: `solo${++this.ids}`, world: worldOf(recipe), name: recipe.name, left: REALM.seconds, hurt: 0 };
  }
  /** The owner lost health inside. */
  crack(amount: number): void {
    if (this.on && (this.on.hurt += amount * SOFT) >= REALM.breaks) this.on = null;
  }

  /** `second` runs once a second with what the law does to both. `hidden` while a scene shows worlds of its own. */
  update(dt: number, owner: Vector3, facing: Vector3, hidden: boolean, second: (law: Law) => void): void {
    if (this.on && !hidden) {
      if ((this.on.left -= dt) <= 0) this.on = null;
      else if ((this.beat += dt) >= 1) {
        this.beat = 0;
        second(this.law!);
      }
    }
    this.turf.update(dt, this.on && { ...this.on, mine: true, owner, facing }, hidden);
  }

  clear(): void {
    this.on = null;
    this.turf.clear();
  }
}
