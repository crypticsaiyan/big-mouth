import { MathUtils, Vector3, type Mesh, type Object3D } from "three";
import type { BossId } from "../../../shared/bosses";
import { assemble } from "../gfx/clay";
import { fuse } from "../gfx/fuse";
import type { Body } from "./body";
import type { BossActor } from "./boss";
import { Skin, type Fold } from "../gfx/skin";
import { Cloth, type ClothSpec } from "./cloth";
import { Legs, type LegSpec } from "./legs";
import { Rig } from "./rig";
import { warriorClips } from "./warriorClips";

export interface WarriorSpec {
  id: BossId;
  height: number;
  aim: number;
  scale?: number;
  /** Resting stance, in degrees, added to every pose. */
  stance: Record<string, [number, number, number]>;
  /** Replaces parts of the stance while nothing else is playing, such as a sword held low. */
  rest?: Record<string, [number, number, number]>;
  /** Slower giants breathe and sway slower. */
  pace?: number;
  clips?: Partial<BossActor["clips"]>;
  /** Joints that disappear as the fight goes on: first list at two thirds health, second at one third. */
  lose: [string[], string[]];
  /** What they hold. */
  held: string[];
  /** Where thrown things leave from. */
  throwFrom: string;
  legs: Pick<LegSpec, "ankle" | "toe" | "stand">;
  /** How far the head may look down, in radians. A face inside a pot cannot. */
  nod?: number;
  /** Half the height of the soft part at the waist. */
  waist?: number;
  /** Capes and coats. */
  cloth: ClothSpec[];
}

/** These pieces are armor or tools and never bend. */
const STIFF = new Set(["head", "jaw", "padL", "padR", "shield", "sword"]);

/** A boss built from painted parts on a human skeleton. All bosses share the same moves, with their own stance and tools. */
export class Warrior implements BossActor {
  readonly rig = new Rig();
  readonly root = this.rig.root;
  readonly id: BossId;
  readonly aim: number;
  readonly height: number;
  readonly skin: BossActor["skin"];
  readonly clips: BossActor["clips"];
  talk = 0;
  readonly legs: Legs;
  look: Vector3 | null = null;
  private gaze = { yaw: 0, pitch: 0 };
  private cloths: Cloth[] = [];
  private jaw = 0;
  private stage = 0;
  /** 1 at ease, 0 during a move. */
  private ease = 1;
  private meshes: Map<string, Mesh>;

  constructor(private spec: WarriorSpec, body: Body) {
    const { clay } = body;
    this.id = spec.id;
    this.aim = spec.aim;
    this.height = spec.height;
    this.skin = body.skin;
    this.meshes = assemble(clay, this.rig, body.paint);
    this.root.scale.setScalar(spec.scale ?? 1);
    this.clips = { ...warriorClips, ...spec.clips };
    const { rig } = this;
    const has = (joint: string) => clay.joints.some((j) => j.name === joint);
    const hip = rig.restAt("legL").y, knee = hip + rig.restAt("shinL").y, waist = rig.restAt("hips").y, chest = waist + rig.restAt("torso").y;
    for (const s of ["L", "R"]) {
      if (!rig.has(`foot${s}`)) rig.joint(`foot${s}`, `shin${s}`, [0, spec.legs.ankle - knee, 0]);
      rig.joint(`step${s}`, rig.root, [0, 0, 0]);
    }
    const elbow = chest + rig.restAt("armL").y + rig.restAt("foreL").y;
    const thick = hip * 0.1;
    const folds: Fold[] = [{ upper: "torso", lower: "hips", at: chest + 0.05, soft: spec.waist ?? 0.35 }];
    for (const [s, side] of [["L", -1], ["R", 1]] as const) {
      folds.push(
        { upper: "hips", lower: `leg${s}`, at: hip - thick, soft: thick * 1.8, most: 0.72, side },
        { upper: `leg${s}`, lower: `shin${s}`, at: knee, soft: thick * 0.8 },
        { upper: `shin${s}`, lower: `foot${s}`, at: spec.legs.ankle * 1.1, soft: spec.legs.ankle * 0.4 },
        { upper: `arm${s}`, lower: `fore${s}`, at: elbow, soft: 0.2 },
      );
    }
    const skin = body.stiff ? null : new Skin(rig, folds);
    const wrapped = new Set(spec.cloth.map((c) => c.joint));
    for (const [joint, mesh] of this.meshes) {
      if (STIFF.has(joint)) continue;
      if (!skin && !wrapped.has(joint)) continue;
      mesh.removeFromParent();
      if (wrapped.has(joint)) {
        const cloth = new Cloth(rig, mesh, spec.cloth.find((c) => c.joint === joint)!);
        this.cloths.push(cloth);
        this.meshes.set(joint, cloth.mesh);
      } else if (skin) {
        const soft = skin.soften(mesh, joint);
        this.root.add(soft);
        this.meshes.set(joint, soft);
      }
    }
    const falling = spec.lose.flat();
    fuse(rig, new Set<Object3D>([...falling.flatMap((j) => this.meshes.get(j) ?? []), ...spec.held.flatMap((j) => (rig.has(j) ? rig.get(j) : []))]));
    for (const j of this.meshes.keys()) if (!falling.includes(j)) this.meshes.delete(j);
    // Giants take long, slow steps.
    this.legs = new Legs(rig, { ...spec.legs, out: 16, stride: (v) => hip * 0.75 + 0.5 * v, run: 7.5, lift: [hip * 0.13, hip * 0.24], shuffle: 0.42 / (spec.pace ?? 1) });
    rig.loosen({
      hips: { f: 6, z: 0.85 }, torso: { f: 5.5, z: 0.68 }, head: { f: 4.5, z: 0.55 }, jaw: { f: 9, z: 0.5 }, padL: { f: 5, z: 0.35 }, padR: { f: 5, z: 0.35 },
      armL: { f: 5.5, z: 0.62 }, armR: { f: 5.5, z: 0.62 }, foreL: { f: 5, z: 0.55 }, foreR: { f: 5, z: 0.55 }, sword: { f: 6, z: 0.6 }, shield: { f: 5, z: 0.5 },
    });
    const pace = spec.pace ?? 1;
    rig.idle = (time, add) => {
      const t = time * pace;
      const b = Math.sin(t * 1.7);
      const hurt = this.stage;
      const pose = (joint: string, x: number, y = 0, z = 0, px = 0, py = 0, pz = 0) => {
        if (!has(joint)) return;
        const s = spec.stance[joint] ?? [0, 0, 0];
        const low = spec.rest?.[joint];
        if (low) [x, y, z] = [x + (low[0] - s[0]) * this.ease, y + (low[1] - s[1]) * this.ease, z + (low[2] - s[2]) * this.ease];
        add(joint, [s[0] + x, s[1] + y, s[2] + z, px, py, pz]);
      };
      const { legs } = this, turn = Math.PI * 2, hold = legs.hold;
      const go = legs.moving * hold, run = legs.running * hold, still = 1 - legs.moving;
      // 1 when the left foot is in front, and 1 in the middle of each foot's time on the floor.
      const a = Math.cos((legs.phase + 0.04) * turn) * go, over = Math.cos((legs.phase - legs.duty / 2) * turn * 2), side = Math.cos((legs.phase - legs.duty / 2) * turn);
      // The weight falls onto each foot and has to be lifted again.
      const drop = go * (over * (0.09 - run * 0.24) - 0.12 - run * 0.12);
      const sway = Math.sin(t * 0.55) * still;
      const gazeY = this.gaze.yaw * (180 / Math.PI), gazeX = this.gaze.pitch * (180 / Math.PI);
      pose("hips", run * 9 + go * 2, a * 9 + sway * 2, -side * go * 3.4 + sway * 2, -side * go * 0.16 + sway * 0.16, b * 0.025 * still - 0.1 - hurt * 0.07 + drop, 0);
      pose("torso", b * 1.8 * still + hurt * 5 + go * 4 + run * 12, -a * (15 + run * 8) + gazeY * 0.28 + Math.sin(t * 0.9) * 2 * still, side * go * 4 - sway * 3 + Math.sin(t * 1.3) * hurt * 1.4);
      pose("head", gazeX - b * 1.2 - hurt * 3 - this.jaw * 5 - go * 3 - run * 14, gazeY * 0.62 + a * 7, side * go * -2 + sway * 1.4 + this.jaw * Math.sin(time * 9) * 2.5);
      pose("jaw", this.jaw * 24);
      const swing = 14 + run * 20;
      pose("armL", -b * 2 * still + a * swing, 0, b * 1.4 - run * 6);
      pose("armR", b * 2 * still - a * swing, 0, -b * 1.4 + run * 6);
      pose("foreL", b * 2.4 * still + a * swing * 0.45 - run * 14);
      pose("foreR", -b * 2.4 * still - a * swing * 0.45 - run * 14);
      for (const j of ["legL", "legR", "shinL", "shinR", "sword", "shield", "cape", "cloth", "shawl"]) pose(j, 0);
      pose("padL", a * 5);
      pose("padR", -a * 5);
    };
  }

  damage(stage: 0 | 1 | 2): void {
    this.stage = stage;
    const { lose } = this.spec;
    lose.forEach((joints, i) => {
      for (const j of joints) {
        const mesh = this.meshes.get(j);
        if (mesh) mesh.visible = stage <= i;
      }
    });
  }

  arm(armed: boolean): void {
    for (const j of this.spec.held) if (this.rig.has(j)) this.rig.get(j).visible = armed;
  }

  hand(out: Vector3): Vector3 {
    return this.rig.get(this.spec.throwFrom).getWorldPosition(out);
  }

  update(dt: number, t: number): void {
    const { root } = this;
    this.jaw = MathUtils.damp(this.jaw, this.talk, 22, dt);
    this.ease = MathUtils.damp(this.ease, this.rig.playing ? 0 : 1, this.rig.playing ? 9 : 4, dt);
    let yaw = 0, pitch = 0;
    if (this.look) {
      const x = this.look.x - root.position.x, z = this.look.z - root.position.z;
      yaw = MathUtils.euclideanModulo(Math.atan2(x, z) - root.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
      yaw = Math.abs(yaw) > 2.2 ? 0 : MathUtils.clamp(yaw, -1.1, 1.1);
      pitch = MathUtils.clamp(Math.atan2(root.position.y + this.height * 0.85 - this.look.y, Math.hypot(x, z)) * 0.8, -0.2, this.spec.nod ?? 0.5);
    }
    this.gaze.yaw = MathUtils.damp(this.gaze.yaw, yaw, 5, dt);
    this.gaze.pitch = MathUtils.damp(this.gaze.pitch, pitch, 5, dt);
    this.legs.walk(dt, this.rig.legs);
    this.rig.update(dt, t);
    this.legs.solve();
    for (const c of this.cloths) c.update(dt);
  }
}
