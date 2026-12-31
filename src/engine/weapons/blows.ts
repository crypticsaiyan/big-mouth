import { type Camera, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { FISTS } from "../../../shared/items";
import type { Recipe } from "../../../shared/recipe";
import { heroClips } from "../actors/hero";
import type { Sound } from "../audio/sound";
import type { CameraMan } from "../camera";
import type { Marks } from "../fx/marks";
import type { Particles } from "../fx/particles";
import { ELEMENT_COLOR, P } from "../gfx/palette";
import { glow, model, own } from "./moves/props";
import type { Holder, Thing, Things } from "./things";

type Step = (dt: number) => boolean;
interface Stage {
  root: Group;
  particles: Particles;
  sound: Sound;
  cam: CameraMan;
  marks: Marks;
  camera: Camera;
}

const TRACER = new CylinderGeometry(0.5, 0.12, 1, 8, 1).rotateX(Math.PI / 2);
const tintOf = (r: Recipe | null) => (!r || r.el === "none" ? "#fff0c8" : ELEMENT_COLOR[r.el]!);
/** Which cut comes when, and how the trail leans. */
const COMBO = [["slashA", 0.35], ["slashB", 2.7], ["chop", 1.45]] as const;

/** How the work of the hands looks: cuts, shots, a rocket, a dive. Who gets hurt is decided elsewhere, in `land`. */
export class Blows {
  private live: Step[] = [];

  constructor(private stage: Stage, private things: Things) {}

  update(dt: number): void {
    // One blow may start the next while it ends.
    if (!this.live.length) return;
    const now = this.live;
    this.live = [];
    this.live.unshift(...now.filter((step) => !step(dt)));
  }
  clear(): void {
    // Everything here ends by itself. Skipping ahead frees what is still in the air.
    for (const step of this.live) step(9);
    this.live = [];
  }

  private later(seconds: number, run: () => void): void {
    let t = 0;
    this.live.push((dt) => {
      if ((t += dt) < seconds) return false;
      // Cleared at the end of a round: nothing lands any more.
      if (dt < 5) run();
      return true;
    });
  }

  /** One cut. `land` is called when the blade gets there. Returns the seconds until then. */
  swing(by: Holder, thing: Thing, combo: number, toward: Vector3, land: () => void): number {
    const long = thing.recipe.move === "spear", heavy = thing.item.heavy ?? false;
    const [clip, tilt] = heavy ? COMBO[2]! : long ? (["thrust", 0] as const) : COMBO[combo % 3]!;
    const at = clip === "chop" ? 0.33 : 0.17, { sound, particles } = this.stage;
    by.hero.rig.play(heroClips[clip]);
    sound.whoosh(heavy ? 1.3 : 0.9);
    this.later(at - 0.05, () => {
      sound.blade();
      this.trail(by, toward, thing.recipe, tilt, (long ? 0.7 : 1.15) + (heavy ? 0.3 : 0));
      if (heavy) particles.burst({ at: by.runner.at.clone().addScaledVector(this.flat(by, toward), 1.4).setY(0.12), bit: "puff", count: 6, color: [P.tooth, P.dust], speed: 6, size: 0.4, gravity: 0, drag: 4, grow: 1.4, life: 0.4 });
    });
    this.later(at, land);
    return at;
  }

  private flat = (by: Holder, toward: Vector3): Vector3 => {
    const v = new Vector3(toward.x - by.runner.at.x, 0, toward.z - by.runner.at.z);
    return v.lengthSq() < 0.01 ? v.set(Math.sin(by.runner.heading), 0, Math.cos(by.runner.heading)) : v.normalize();
  };

  /** The torn air behind a blade. */
  private trail(by: Holder, toward: Vector3, r: Recipe, tilt: number, size: number): void {
    const mesh = glow("slash", tintOf(r), size, 9), way = this.flat(by, toward);
    let t = 0;
    this.stage.root.add(mesh);
    this.live.push((dt) => {
      const k = (t += dt) / 0.26;
      mesh.position.copy(by.runner.at).addScaledVector(way, 1.25).setY(by.runner.at.y + 1.15);
      mesh.material.uniforms.uK!.value = Math.min(1, k);
      mesh.userData.tilt = tilt;
      if (k < 1) return false;
      this.free(mesh);
      return true;
    });
  }

  private free(o: Mesh | Group): void {
    o.removeFromParent();
    o.traverse((m) => {
      if (!(m instanceof Mesh)) return;
      if (m.geometry !== TRACER) m.geometry.dispose();
      m.material.dispose();
    });
  }

  /** A star of fire at the barrel. */
  private flash(at: Vector3, size: number): void {
    const mesh = glow("impact", "#ffb43a", size * (0.8 + Math.random() * 0.4), 10);
    let left = 0.05;
    mesh.position.copy(at);
    mesh.material.uniforms.uK!.value = 0.1;
    mesh.material.uniforms.uSeed!.value = Math.floor(Math.random() * 90);
    this.stage.root.add(mesh);
    this.live.push((dt) => {
      if ((left -= dt) > 0) return false;
      this.free(mesh);
      return true;
    });
  }

  /** One pull of the trigger. `land` is called when it arrives. */
  shot(thing: Thing, to: Vector3, land: () => void): void {
    const { recipe, item } = thing, { sound, particles, cam } = this.stage, from = this.things.tip(thing, new Vector3()), way = to.clone().sub(from).normalize();
    const quiet = recipe.move === "arrow" || recipe.move === "knives" || !recipe.move, big = recipe.move === "snipe", spray = item.wide > 0.6, light = recipe.move === "laser";
    thing.kick = big ? 1.6 : quiet ? 0.5 : Math.min(1.2, 0.5 + item.pace);
    if (quiet) {
      sound.whoosh(0.8);
      if (recipe.move === "arrow") sound.blade();
      else if (!recipe.move) sound.pew();
    } else {
      if (light) sound.pew();
      else sound.shot(big ? 1.8 : spray ? 1.6 : 0.8);
      this.flash(from, big ? 1.1 : spray ? 0.85 : 0.45);
      cam.shake(big ? 0.4 : spray ? 0.2 : 0.05);
      if (!light) particles.burst({ at: from.clone().addScaledVector(way, -0.6), bit: "shard", count: 1, color: "#ffc42e", speed: 4, toward: new Vector3(-way.z, 1, way.x), spread: 0.3, size: 0.12, gravity: 18, life: 0.5 });
    }
    if (big) particles.ring(from, 1.8, "#ffd9a0", 0.25, this.stage.camera.quaternion);
    for (let i = 0; i < (spray ? 7 : 1); i++) {
      const end = to.clone();
      if (i) end.add(new Vector3((Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 1.5));
      this.fly(quiet ? this.missile(recipe) : this.tracer(tintOf(recipe), big ? 0.13 : light ? 0.12 : 0.085), from, end, quiet ? 34 : 70, i ? () => {} : land);
    }
  }

  private tracer(color: string, thick: number): Group {
    const mesh = new Mesh(TRACER, new MeshBasicMaterial({ color, fog: false })), root = new Group();
    mesh.material.color.multiplyScalar(2.2);
    mesh.scale.set(thick, thick, 2.2);
    mesh.position.z = -1.1;
    return own(root.add(mesh));
  }

  /** What leaves a bow, a hand, or a gun nobody has thought of before. */
  private missile(r: Recipe): Group {
    const root = new Group();
    if (r.move === "arrow") root.add(model("arrow", r.el));
    else if (r.move === "knives") {
      const star = model(/knife|knives|dagger|kunai|axe/i.test(r.name) ? "dagger" : "shuriken", r.el);
      star.rotation.x = Math.PI / 2;
      root.add(star);
    } else root.add(glow("orb", r.parts[0]?.color ?? tintOf(r), 0.26));
    const trail = glow("comet", tintOf(r), 0.2);
    trail.position.z = -0.4;
    root.add(trail);
    return root;
  }

  private fly(node: Group, from: Vector3, to: Vector3, speed: number, land: () => void): void {
    const time = Math.max(0.02, from.distanceTo(to) / speed);
    let t = 0;
    node.position.copy(from);
    node.lookAt(to);
    node.visible = false;
    this.stage.root.add(node);
    this.live.push((dt) => {
      const k = Math.min(1, (t += dt) / time);
      node.visible = k > 0.03;
      node.position.lerpVectors(from, to, k);
      if (k < 1) return false;
      this.free(node);
      if (dt < 5) land();
      return true;
    });
  }

  /** A rocket flies where it was pointed, and everybody can see where that is. */
  rocket(thing: Thing, to: Vector3, land: (at: Vector3) => void): void {
    const from = this.things.tip(thing, new Vector3()), { sound, particles, cam, marks } = this.stage, time = Math.max(0.22, from.distanceTo(to) / 19);
    const node = model("rocket", thing.recipe.el === "fire" ? "none" : thing.recipe.el), jet = glow("comet", "#ff8a1f", 0.42);
    let t = 0;
    jet.position.z = -0.6;
    node.add(jet);
    node.position.copy(from);
    node.lookAt(to);
    this.stage.root.add(node);
    marks.circle(thing.item.reach, time).place(to.x, to.z);
    thing.kick = 1.6;
    this.flash(from, 1.1);
    sound.shot(1.4);
    sound.rocket(0.6);
    cam.shake(0.3);
    this.live.push((dt) => {
      const k = Math.min(1, (t += dt) / time);
      node.position.lerpVectors(from, to, k);
      particles.burst({ at: node.position, bit: "puff", count: 1, color: ["#ffffff", "#d9d3cc"], speed: 1, size: 0.2, gravity: -0.4, drag: 3, grow: 1.6, life: 0.6 });
      if (k < 1) return false;
      this.free(node);
      if (dt > 5) return true;
      this.blast(to, thing.item.reach, thing.recipe.el === "none" ? "#ff8a2a" : tintOf(thing.recipe));
      land(to);
      return true;
    });
  }

  blast(at: Vector3, size: number, tint: string): void {
    const { sound, particles, cam } = this.stage, high = at.clone().setY(Math.max(0.8, at.y));
    sound.blast(size / 3);
    cam.shake(0.45);
    cam.kick(3);
    particles.explode(high, size * 0.85, tint, 0.9);
    particles.ring(at.clone().setY(0.07), size * 1.7, tint, 0.45);
    particles.burst({ at: high, bit: "flame", count: 10, color: [tint, "#ffb03a"], speed: 10, size: 0.34, gravity: -3, drag: 2.6, grow: 1.5, life: 0.7 });
    particles.burst({ at: high.clone().setY(0.3), bit: "puff", count: 7, color: ["#4a4048", "#6d6068"], speed: 7, size: 0.6, gravity: -2.5, drag: 2.4, grow: 1.6, life: 1 });
  }

  /** Straight down out of the air. The mark on the floor is the warning. `move` is false when somebody else moves this body. */
  dive(by: Holder, to: Vector3, reach: number, move: boolean, land: () => void): number {
    const { runner, hero } = by, { sound, particles, cam, marks } = this.stage, time = Math.min(0.62, Math.max(0.38, runner.at.distanceTo(to) / 17));
    let t = 0;
    hero.rig.play(heroClips.dive);
    if (move) runner.dive(to, time);
    marks.circle(reach, time).place(to.x, to.z);
    sound.rocket(0.4);
    sound.whoosh(1.4);
    this.live.push((dt) => {
      const chest = runner.at.clone().setY(runner.at.y + 1);
      particles.burst({ at: chest, bit: "star", count: 1, color: ["#ffffff", P.bulb], speed: 1, size: 0.3, gravity: 0, life: 0.25 });
      if ((t += dt) < time) return false;
      if (dt > 5) return true;
      sound.blast(0.7);
      sound.smack(1.4);
      cam.shake(0.5);
      cam.kick(4);
      particles.ring(to.clone().setY(0.08), reach * 1.6, P.tooth, 0.4);
      particles.ring(to.clone().setY(0.1), reach, P.bulb, 0.3);
      particles.burst({ at: to.clone().setY(0.2), bit: "puff", count: 12, color: [P.tooth, P.dust], speed: 9, size: 0.45, gravity: 0, drag: 3.6, grow: 1.6, life: 0.5 });
      particles.burst({ at: to.clone().setY(0.2), bit: "shard", count: 12, color: ["#a87c55", "#c79f72", "#7d5a40"], speed: 10, size: 0.28, gravity: 22, life: 0.8 });
      land();
      return true;
    });
    return time;
  }

  /** Empty hands. `step` counts through the series in FISTS. */
  punch(by: Holder, toward: Vector3, step: number, land: () => void): number {
    const { sound, particles, camera } = this.stage, { lands } = FISTS[step]!, last = step === FISTS.length - 1;
    by.hero.rig.play(heroClips[(["jabL", "jabR", "hook", "boot"] as const)[step]!]);
    sound.whoosh(last ? 1 : 0.55);
    this.later(lands, () => {
      const at = by.runner.at.clone().addScaledVector(this.flat(by, toward), last ? 1.3 : 1);
      particles.ring(at.setY(at.y + 1.15), last ? 1.5 : 0.7, "#ffffff", 0.18, new Quaternion().copy(camera.quaternion));
      land();
    });
    return lands;
  }
}
