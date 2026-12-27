import { Group, MathUtils, Quaternion, Vector3 } from "three";
import type { Recipe } from "../../../shared/recipe";
import { P } from "../gfx/palette";
import type { Sound } from "../audio/sound";
import type { Particles } from "../fx/particles";
import { wordMesh, type WordMesh } from "../fx/popups";
import { buildWeapon, type BuiltWeapon } from "./builder";
import { heldSize } from "./attacks";

const v = new Vector3();
const q = new Quaternion();

/**
 * The signature move: letters burst out of the mouth, spin while the forge thinks, crash together and become the weapon.
 * The spin has no fixed length, so it hides however long the AI takes.
 */
export class Forging {
  private word: WordMesh;
  private time = 0;
  private recipe: Recipe | null = null;
  private weapon: BuiltWeapon | null = null;
  private slam = -1;
  private assembled = -1;
  private struck = 0;
  private boost = 1;
  private turn = 0;
  /** Shortest time the letters stay up, so instant weapons still get their moment. */
  static readonly MIN = 0.5;

  constructor(
    private parent: Group,
    text: string,
    private anchor: (out: Vector3) => Vector3,
    private mouth: (out: Vector3) => Vector3,
    private particles: Particles,
    private sound: Sound,
  ) {
    this.word = wordMesh(text.slice(0, 22), P.bulb);
    this.word.root.visible = true;
    parent.add(this.word.root);
    this.word.letters.forEach((l, i) => {
      l.userData = { x: l.position.x, delay: i * 0.035, spun: false };
      l.scale.setScalar(0.001);
    });
  }

  supply(recipe: Recipe, boost = 1): void {
    this.recipe = recipe;
    this.boost = boost;
  }

  /** What hangs in the air right now: the letters, or the thing they become. */
  get shown(): Group[] {
    return this.weapon ? [this.weapon.root] : [this.word.root];
  }

  cancel(): void {
    this.word.dispose();
    this.weapon?.dispose();
  }

  /** Returns the finished weapon once, when it is ready. */
  update(dt: number, camera: Quaternion): BuiltWeapon | null {
    this.time += dt;
    const { letters } = this.word;
    const size = MathUtils.clamp(4.6 / Math.max(letters.length, 3), 0.34, 0.8);
    this.anchor(v);
    this.word.root.position.copy(v);
    this.word.root.quaternion.copy(camera);
    this.mouth(v);
    const from = this.word.root.worldToLocal(v.clone());

    if (this.slam < 0) {
      letters.forEach((l, i) => {
        const d = l.userData as { x: number; delay: number; spun: boolean };
        const k = MathUtils.clamp((this.time - d.delay) / 0.26, 0, 1);
        if (k > 0 && !d.spun) {
          d.spun = true;
          this.sound.letter(i);
        }
        const e = 1 - Math.pow(1 - k, 3);
        const wait = Math.max(0, this.time - 0.75);
        const mix = Math.min(1, wait * 1.6);
        // First it spells the word, then (if the forge needs longer) the letters orbit like sparks.
        const ang = (i / letters.length) * Math.PI * 2 + wait * 6;
        const r = 1.25;
        const tx = MathUtils.lerp(d.x * size, Math.cos(ang) * r, mix);
        const ty = MathUtils.lerp(Math.sin(this.time * 9 + i) * 0.06, Math.sin(ang) * r * 0.42, mix);
        const tz = MathUtils.lerp(0, Math.sin(ang) * r, mix);
        l.position.set(MathUtils.lerp(from.x, tx, e), MathUtils.lerp(from.y, ty, e) + Math.sin(e * Math.PI) * 0.7, MathUtils.lerp(from.z, tz, e));
        l.scale.setScalar(Math.max(0.001, size * e * (1 + 0.5 * Math.sin(e * Math.PI))));
        l.rotation.set(0, (1 - e) * 5 + wait * 3 * mix, (1 - e) * 2);
      });
      // A real move is not built from pieces: a short shout and the body goes.
      if (this.recipe && this.time > (this.recipe.move || (this.recipe.boost && !this.recipe.parts.length) ? 0.24 : Forging.MIN) + letters.length * 0.02) this.slam = 0;
      return null;
    }

    if (this.assembled < 0) {
      this.slam += dt;
      const k = Math.min(1, this.slam / 0.13);
      for (const l of letters) {
        l.position.multiplyScalar(1 - k * 0.55);
        l.scale.setScalar(Math.max(0.001, size * (1 - k * 0.8)));
        l.rotation.z += dt * 22;
      }
      if (k >= 1) {
        this.word.root.visible = false;
        this.anchor(v);
        const small = (this.recipe!.move ?? this.recipe!.boost) !== undefined;
        this.particles.burst({ at: v, bit: "star", count: small ? 6 : 12, color: [P.bulb, P.tooth, P.lip], speed: small ? 6 : 9, size: 0.42, gravity: 8, life: small ? 0.3 : 0.55 });
        this.particles.ring(v, small ? 0.9 : 2.6, P.bulb, 0.3, q.copy(camera));
        this.weapon = buildWeapon(this.recipe!);
        // Start and end the reveal at a three-quarter view, so the silhouette reads before it flies.
        this.turn = 2 * Math.atan2(camera.y, camera.w) - 0.75;
        this.weapon.root.scale.setScalar(this.weapon.carry ? Math.max(1, this.boost * 0.85) : heldSize(this.recipe!) * this.boost);
        this.parent.add(this.weapon.root);
        this.weapon.pieces.forEach((p, i) => {
          p.userData.from = new Vector3(Math.sin(i * 2.4) * 3, 2.2 + (i % 3), Math.cos(i * 2.4) * 3);
        });
        this.assembled = 0;
      }
      return null;
    }

    this.assembled += dt;
    const w = this.weapon!;
    this.anchor(w.root.position);
    if (!w.carry) w.root.rotation.set(0.12, this.turn + Math.min(1.35, this.assembled * 3), 0);
    const gap = 0.036;
    let done = true;
    w.pieces.forEach((p, i) => {
      const k = MathUtils.clamp((this.assembled - i * gap) / 0.15, 0, 1);
      if (k < 1) done = false;
      p.position.copy(p.userData.from as Vector3).multiplyScalar(1 - k * k);
      p.scale.setScalar(Math.max(0.001, k));
      if (k >= 1 && this.struck === i) {
        this.struck++;
        this.sound.piece(i);
      }
    });
    if (!done) return null;
    w.fuse();
    if (w.carry) this.sound.ready();
    else this.sound.forged();
    this.word.dispose();
    return w;
  }
}
