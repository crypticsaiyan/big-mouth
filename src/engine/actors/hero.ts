import { Group, MathUtils, Matrix4, Mesh, Skeleton, SkinnedMesh, Vector3, type Bone, type Material, type Object3D } from "three";
import { assemble } from "../gfx/clay";
import { fuse } from "../gfx/fuse";
import type { Matter } from "../gfx/matter";
import { bend, restOf, Skin, type Fold } from "../gfx/skin";
import type { Body } from "./body";
import { Cloth } from "./cloth";
import { Legs } from "./legs";
import { Rig, type Clip } from "./rig";
import { strikeClips } from "./strikes";

const TUCK = { hips: [0, 0, 0, 0, -0.2, 0], body: [52, 0, 0], hood: [34, 0, 0], armL: [-78, 0, 16], armR: [-78, 0, -16], foreL: [-96, 0, 0], foreR: [-96, 0, 0], legL: [-104, 0, 0, 0, -0.16, 0.06], legR: [-96, 0, 0, 0, -0.16, 0.06], shinL: [122, 0, 0], shinR: [116, 0, 0], footL: [20, 0, 0], footR: [20, 0, 0] } satisfies Clip["keys"][number][1];

/** Moves the game asks for by name. Angles are added to the standing or running body. */
export const heroClips = {
  cheer: {
    keys: [
      [0.16, { hips: [0, 0, 0, 0, -0.16, 0], body: [20, 0, 0], armL: [30, 0, -10], armR: [30, 0, 10], foreL: [-40, 0, 0], foreR: [-40, 0, 0], hood: [14, 0, 0] }, "out"],
      [0.42, { hips: [0, 0, 0, 0, 0.04, 0], body: [-14, 0, 0], armL: [-166, 0, -16], armR: [-166, 0, 16], hood: [-20, 0, 0] }, "back"],
      [0.8, { hips: [0, 0, 4, 0.03, -0.05, 0], body: [-6, 10, 0], armL: [-150, 0, -26], armR: [-168, 0, 12], foreL: [-30, 0, 0], hood: [-14, 0, 0] }],
      [1.2, { hips: [0, 0, -4, -0.03, -0.01, 0], body: [-10, -10, 0], armL: [-168, 0, -12], armR: [-150, 0, 26], foreR: [-30, 0, 0], hood: [-18, 0, 0] }],
      [1.6, { hips: [0, 0, 4, 0.03, -0.05, 0], body: [-6, 10, 0], armL: [-150, 0, -26], armR: [-168, 0, 12], foreL: [-30, 0, 0], hood: [-14, 0, 0] }],
      [2.6, { body: [-8, 0, 0], armL: [-164, 0, -18], armR: [-164, 0, 18], hood: [-18, 0, 0] }],
    ],
  },
  /** Drawing back while the word turns into a weapon. */
  windup: {
    keys: [
      [0.24, { hips: [0, 24, 0, 0, -0.07, -0.09], body: [-8, 30, 0], hood: [0, -44, 0], armR: [-128, 0, 34], foreR: [-74, 0, 0], armL: [-66, 0, -8], foreL: [-6, 0, 0] }, "out"],
      [2.5, { hips: [0, 28, 0, 0, -0.1, -0.12], body: [-12, 36, 0], hood: [2, -52, 0], armR: [-140, 0, 40], foreR: [-88, 0, 0], armL: [-72, 0, -8], foreL: [-2, 0, 0] }, "out"],
    ],
    release: 0.25,
  },
  throw: {
    keys: [
      [0.09, { hips: [4, -20, 0, 0, -0.16, 0.2], body: [26, -34, 0], hood: [-14, 40, 0], armR: [-74, 0, -10], foreR: [16, 0, 0], armL: [34, 0, -30], foreL: [-40, 0, 0], stepL: [0, 0, 0, 0, 0, 0.18] }, "in"],
      [0.26, { hips: [6, -30, 0, 0, -0.18, 0.24], body: [34, -48, 0], hood: [-18, 58, 0], armR: [-18, 0, -34], foreR: [-8, 0, 0], armL: [44, 0, -34], foreL: [-50, 0, 0], stepL: [0, 0, 0, 0, 0, 0.2] }, "out"],
      [0.42, { hips: [4, -20, 0, 0, -0.12, 0.14], body: [22, -30, 0], hood: [-10, 34, 0], armR: [-10, 0, -20], foreR: [-20, 0, 0], armL: [20, 0, -18], foreL: [-30, 0, 0], stepL: [0, 0, 0, 0, 0, 0.1] }, "inOut"],
    ],
    release: 0.3,
  },
  /** A leap with both hands over the head, down onto the target. */
  swing: {
    legs: true,
    keys: [
      [0.16, { hips: [-14, 0, 0], body: [-24, 0, 0], hood: [16, 0, 0], armL: [-190, 0, 14], armR: [-190, 0, -14], foreL: [-46, 0, 0], foreR: [-46, 0, 0], legL: [-62, 0, 0], shinL: [92, 0, 0], legR: [24, 0, 0], shinR: [64, 0, 0], footL: [24, 0, 0], footR: [36, 0, 0] }, "out"],
      [0.28, { hips: [-10, 0, 0], body: [-28, 0, 0], hood: [18, 0, 0], armL: [-198, 0, 14], armR: [-198, 0, -14], foreL: [-54, 0, 0], foreR: [-54, 0, 0], legL: [-70, 0, 0], shinL: [96, 0, 0], legR: [30, 0, 0], shinR: [70, 0, 0], footL: [24, 0, 0], footR: [36, 0, 0] }, "linear"],
      [0.4, { hips: [16, 0, 0], body: [46, 0, 0], hood: [-26, 0, 0], armL: [-48, 0, 12], armR: [-48, 0, -12], foreL: [4, 0, 0], foreR: [4, 0, 0], legL: [-46, 0, 0], shinL: [40, 0, 0], legR: [26, 0, 0], shinR: [34, 0, 0] }, "in"],
      [0.62, { hips: [10, 0, 0], body: [38, 0, 0], hood: [-20, 0, 0], armL: [-30, 0, 8], armR: [-30, 0, -8], legL: [-54, 0, 0], shinL: [66, 0, 0], legR: [-10, 0, 0], shinR: [52, 0, 0] }, "out"],
    ],
    release: 0.24,
  },
  /** Both hands out, a beam between them. */
  brace: {
    keys: [
      [0.1, { hips: [8, 0, 0, 0, -0.17, -0.04], body: [16, 0, 0], hood: [-12, 0, 0], armL: [-74, 0, 26], armR: [-74, 0, -26], foreL: [0, 0, 0], foreR: [0, 0, 0], stepL: [0, 0, 0, 0, 0, 0.16], stepR: [0, 0, 0, 0, 0, -0.18] }, "back"],
      [1.1, { hips: [6, 0, 0, 0, -0.2, -0.1], body: [10, 0, 0], hood: [-8, 0, 0], armL: [-78, 0, 26], armR: [-78, 0, -26], stepL: [0, 0, 0, 0, 0, 0.16], stepR: [0, 0, 0, 0, 0, -0.18] }],
    ],
  },
  /** Holding something enormous over the head, then hurling it. */
  raise: {
    keys: [
      [0.14, { hips: [0, 0, 0, 0, -0.2, 0], body: [24, 0, 0], armL: [10, 0, -18], armR: [10, 0, 18], foreL: [-50, 0, 0], foreR: [-50, 0, 0] }, "out"],
      [0.4, { hips: [0, 0, 0, 0, 0, 0], body: [-16, 0, 0], hood: [-26, 0, 0], armL: [-164, 0, -8], armR: [-164, 0, 8], foreL: [14, 0, 0], foreR: [14, 0, 0], stepL: [0, 0, 0, -0.08, 0, 0.06], stepR: [0, 0, 0, 0.08, 0, -0.06] }, "back"],
      [1.7, { hips: [0, 0, 0, 0, -0.06, 0], body: [-20, 0, 0], hood: [-30, 0, 0], armL: [-168, 0, -14], armR: [-168, 0, 14], foreL: [10, 0, 0], foreR: [10, 0, 0], stepL: [0, 0, 0, -0.08, 0, 0.06], stepR: [0, 0, 0, 0.08, 0, -0.06] }],
    ],
  },
  heave: {
    keys: [
      [0.13, { hips: [12, 0, 0, 0, -0.24, 0.24], body: [40, 0, 0], hood: [-34, 0, 0], armL: [-66, 0, 6], armR: [-66, 0, -6], foreL: [16, 0, 0], foreR: [16, 0, 0], stepL: [0, 0, 0, 0, 0, 0.3], stepR: [0, 0, 0, 0, 0, -0.1] }, "in"],
      [0.7, { hips: [8, 0, 0, 0, -0.18, 0.16], body: [28, 0, 0], hood: [-24, 0, 0], armL: [-54, 0, 6], armR: [-54, 0, -6], foreL: [8, 0, 0], foreR: [8, 0, 0], stepL: [0, 0, 0, 0, 0, 0.3], stepR: [0, 0, 0, 0, 0, -0.1] }, "out"],
    ],
  },
  /** The name of a power is shouted with the whole body: chest out, one hand cutting across. */
  call: {
    keys: [
      [0.12, { hips: [0, -14, 0, 0, -0.1, 0], body: [14, -26, 0], hood: [-4, 30, 0], armR: [-40, 0, -54], foreR: [-70, 0, 0], armL: [-20, 0, -20] }, "out"],
      [0.3, { hips: [0, 16, 0, 0, -0.06, 0], body: [-12, 26, 0], hood: [-8, -30, 0], armR: [-78, 0, 58], foreR: [14, 0, 0], armL: [16, 0, -34], foreL: [-30, 0, 0] }, "back"],
      [1.0, { hips: [0, 14, 0, 0, -0.05, 0], body: [-10, 22, 0], hood: [-8, -26, 0], armR: [-80, 0, 54], foreR: [10, 0, 0], armL: [14, 0, -32], foreL: [-30, 0, 0] }],
    ],
    release: 0.3,
  },
  roll: { legs: true, keys: [[0.08, TUCK, "out"], [0.32, TUCK, "linear"]], release: 0.14 },
  hurt: {
    keys: [
      [0.07, { hips: [-10, 12, 0, 0, -0.1, -0.16], body: [-26, 18, 10], hood: [-24, 16, 12], eyes: [0, 0, 0, 0, -0.012, 0], armL: [-54, 0, -50], armR: [-34, 0, 46], foreL: [-30, 0, 0], foreR: [-40, 0, 0] }, "snap"],
      [0.26, { hips: [6, 0, 0, 0, -0.22, -0.06], body: [30, -6, -4], hood: [18, 0, -4], eyes: [0, 0, 0, 0, -0.012, 0], armL: [-20, 0, 10], armR: [-10, 0, -8], foreL: [-60, 0, 0], foreR: [-60, 0, 0] }, "inOut"],
      [0.42, { hips: [2, 0, 0, 0, -0.1, 0], body: [12, 0, 0], hood: [6, 0, 0], foreL: [-20, 0, 0], foreR: [-20, 0, 0] }],
    ],
  },
  fallen: {
    legs: true,
    keys: [
      [0.2, { hips: [-30, 0, 0, 0, 0.12, -0.2], body: [-20, 0, 0], hood: [-20, 0, 0], armL: [-90, 0, -50], armR: [-90, 0, 50], legL: [-40, 0, 0, 0, 0.1, 0], shinL: [30, 0, 0], legR: [-24, 0, 0, 0, 0.1, 0], shinR: [40, 0, 0] }, "out"],
      [0.5, { hips: [78, 0, 6, 0, -0.76, 0.1], body: [4, 0, 0], hood: [-14, 20, 0], armL: [-120, 0, -40], armR: [-150, 0, 30], legL: [84, 0, -8, 0, -0.76, -0.02], shinL: [30, 0, 0], legR: [78, 0, 10, 0, -0.76, -0.02], shinR: [20, 0, 0], footL: [50, 0, 0], footR: [50, 0, 0] }, "in"],
      [60, { hips: [84, 0, 6, 0, -0.8, 0.1], body: [2, 0, 0], hood: [-4, 26, 0], armL: [-110, 0, -40], armR: [-150, 0, 36], legL: [84, 0, -8, 0, -0.78, -0.02], legR: [82, 0, 10, 0, -0.78, -0.02], footL: [60, 0, 0], footR: [60, 0, 0] }, "out"],
    ],
  },
  /** Off the feet, through the air and flat on the back, with a small bounce. */
  knockout: {
    legs: true,
    keys: [
      [0.07, { hips: [-20, 0, 0, 0, 0.02, -0.1], body: [-36, 0, 8], hood: [-32, 14, 0], armL: [-64, 0, -64], armR: [-50, 0, 60], foreL: [-20, 0, 0], foreR: [-30, 0, 0], legL: [-34, 0, -6], shinL: [36, 0, 0], legR: [-12, 0, 8], shinR: [54, 0, 0] }, "snap"],
      [0.32, { hips: [-60, 0, 8, 0, -0.1, -0.16], body: [-24, 0, 4], hood: [-20, 8, 0], armL: [-132, 0, -46], armR: [-120, 0, 52], foreL: [-14, 0, 0], foreR: [-24, 0, 0], legL: [-86, 0, -10, 0, -0.1, -0.1], shinL: [46, 0, 0], legR: [-58, 0, 12, 0, -0.1, -0.1], shinR: [62, 0, 0] }, "out"],
      [0.5, { hips: [-88, 0, 4, 0, -0.72, -0.1], body: [6, 0, 0], hood: [16, 0, 0], armL: [-150, 0, -50], armR: [-140, 0, 54], legL: [-112, 0, -12, 0, -0.7, -0.06], shinL: [34, 0, 0], legR: [-104, 0, 14, 0, -0.7, -0.06], shinR: [44, 0, 0] }, "in"],
      [0.64, { hips: [-84, 0, 2, 0, -0.6, -0.1], body: [-10, 0, 0], hood: [-12, 0, 0], armL: [-120, 0, -56], armR: [-112, 0, 60], legL: [-98, 0, -12, 0, -0.6, -0.06], shinL: [26, 0, 0], legR: [-92, 0, 14, 0, -0.6, -0.06], shinR: [40, 0, 0] }, "out"],
      [0.8, { hips: [-88, 0, 2, 0, -0.74, -0.1], body: [2, 0, 0], hood: [2, 18, 0], armL: [-96, 0, -72], armR: [-104, 0, 70], legL: [-88, 0, -13, 0, -0.74, -0.06], shinL: [6, 0, 0], legR: [-90, 0, 14, 0, -0.74, -0.06], shinR: [22, 0, 0] }, "in"],
      [60, { hips: [-88, 0, 2, 0, -0.76, -0.1], body: [2, 0, 0], hood: [2, 22, 0], armL: [-94, 0, -74], armR: [-102, 0, 72], legL: [-88, 0, -14, 0, -0.76, -0.06], shinL: [4, 0, 0], legR: [-90, 0, 15, 0, -0.76, -0.06], shinR: [20, 0, 0] }, "out"],
    ],
  },
  ...strikeClips,
} satisfies Record<string, Clip>;

export type HeroPose = "windup" | "swing" | "throw" | "brace" | "raise" | "heave" | "call" | "none" | keyof typeof strikeClips;
/** The weapon sits in one hand or between two while the body does this. */
export const GRIP: Partial<Record<HeroPose, 1 | 2>> = { windup: 1, brace: 2, stance: 1, aim: 1, hip: 2, draw: 2, gather: 2, invoke: 1, sweep: 1 };
/** Here the feet are off to the rival: nobody steers. */
export const LEAPS = new Set<HeroPose>(["swing", "punch", "uppercut", "kick", "flurry", "slam", "spin", "tackle", "cut"]);

const FOLDS: Fold[] = [
  { upper: "body", lower: "hips", at: 1.02, soft: 0.13 },
  { upper: "hips", lower: "legL", at: 0.84, soft: 0.17, most: 0.85, side: -1 },
  { upper: "hips", lower: "legR", at: 0.84, soft: 0.17, most: 0.85, side: 1 },
  { upper: "legL", lower: "shinL", at: 0.48, soft: 0.09 },
  { upper: "legR", lower: "shinR", at: 0.48, soft: 0.09 },
  { upper: "shinL", lower: "footL", at: 0.12, soft: 0.05 },
  { upper: "shinR", lower: "footR", at: 0.12, soft: 0.05 },
  { upper: "armL", lower: "foreL", at: 1.15, soft: 0.08 },
  { upper: "armR", lower: "foreR", at: 1.15, soft: 0.08 },
  { upper: "foreL", lower: "handL", at: 0.86, soft: 0.05 },
  { upper: "foreR", lower: "handR", at: 0.86, soft: 0.05 },
];

/** The player. You see the hero from behind most of the time, so the whole body has to tell the story. */
export class Hero {
  readonly rig = new Rig();
  readonly root = this.rig.root;
  readonly skin: Matter[];
  readonly legs: Legs;
  /** 0 silent, 1 shouting. Eased toward by update(). */
  mouth = 0;
  private voice = 0;
  private readonly sockets?: [Group, Vector3][];
  private readonly eyes?: Group;
  private readonly smile?: number[];
  private readonly lids?: number[];
  /** -1 to 1, leaning into a turn. */
  lean = 0;
  /** What the eyes follow, in the world. */
  look: Vector3 | null = null;
  /** Seconds the body still gives way after a landing: a spring at the hips. */
  private dip = 0;
  private dipping = 0;
  private air = 0;
  /** Hanging in the air on purpose. */
  flying = false;
  private glide = 0;
  /** What the hands are busy with between two moves. */
  wield: "melee" | "gun" | null = null;
  private arms = { blade: 0, gun: 0 };
  /** Is this the other player? Some things only show on your own body. */
  rival = false;
  private rise = 0;
  private height = 0;
  private push = { ahead: 0, side: 0 };
  private was = new Vector3();
  private gaze = { yaw: 0, pitch: 0 };
  private coat: Cloth | null = null;
  /** Where words and weapons come out. */
  readonly muzzle = new Group();

  constructor(body: Body) {
    const { rig } = this;
    this.skin = body.skin;
    const meshes = assemble(body.clay, rig, body.paint);
    // Turn first, then tumble.
    this.root.rotation.order = "YXZ";
    this.muzzle.position.set(0, 0.08, 0.32);
    rig.get("hood").add(this.muzzle);
    for (const s of ["L", "R"]) {
      if (!rig.has(`foot${s}`)) rig.joint(`foot${s}`, `shin${s}`, [0, -0.38, 0]);
      if (!rig.has(`hand${s}`)) rig.joint(`hand${s}`, `fore${s}`, [0, -0.29, 0]);
      rig.joint(`step${s}`, rig.root, [0, 0, 0]);
    }
    for (const [joint, mesh] of body.worn ?? []) rig.get(joint).add(mesh);
    // The block wardrobe bakes its weights into the reusable clothing patterns.
    let skeleton: Skeleton | null = null;
    if (meshes.get("body")?.geometry.hasAttribute("skinWeight")) {
      const names = rig.names, hips = rig.restAt("hips");
      skeleton = new Skeleton(names.map(n => rig.get(n) as unknown as Bone),
        names.map(n => new Matrix4().setPosition(restOf(rig, n).negate())));
      this.sockets = ["legL", "legR"].map(n => [rig.get(n), rig.restAt(n).sub(hips)]);
    }
    this.smile = meshes.get("mouth")?.morphTargetInfluences;
    if (this.smile && meshes.has("eyes")) {
      this.eyes = rig.get("eyes");
      this.lids = meshes.get("eyes")!.morphTargetInfluences;
    }
    const skin = body.stiff || skeleton ? null : new Skin(rig, FOLDS);
    for (const [joint, mesh] of meshes) {
      if (skeleton && mesh.geometry.hasAttribute("skinWeight")) {
        mesh.removeFromParent();
        this.root.add(bend(mesh.geometry, mesh.material as Material, skeleton));
      } else if (skin && joint !== "hood" && joint !== "cloak") {
        mesh.removeFromParent();
        this.root.add(skin.soften(mesh, joint));
      }
    }
    const cloak = meshes.get("cloak");
    if (cloak) this.coat = new Cloth(rig, cloak, {
      joint: "cloak", hold: [1, 0.5, 0.16, 0.03, 0.006, 0.003], gravity: 15,
      body: [["hips", "cloak", 0.17], ["legL", "shinL", 0.15], ["legR", "shinR", 0.15], ["shinL", "footL", 0.12], ["shinR", "footR", 0.12]],
    });
    fuse(rig);
    this.legs = new Legs(rig, { ankle: 0.1, toe: skeleton ? 0.24 : 0.13, stand: [Math.max(0.15, rig.restAt("legR").x), 0.1], out: 12, stride: (v) => 1 + 0.24 * v, run: 4.2, lift: [0.12, 0.33], shuffle: 0.2 });
    rig.loosen({
      hips: { f: 7, z: 0.8 }, body: { f: 6, z: 0.62 }, hood: { f: 5, z: 0.55 }, cloak: { f: 6, z: 0.6 },
      armL: { f: 5.5, z: 0.55 }, armR: { f: 5.5, z: 0.55 }, foreL: { f: 5, z: 0.5 }, foreR: { f: 5, z: 0.5 }, handL: { f: 4, z: 0.35 }, handR: { f: 4, z: 0.35 },
    });

    rig.idle = (t, add) => {
      const v = this.voice, { legs, air, push } = this;
      const go = legs.moving * (1 - air), run = legs.running * (1 - air), still = (1 - legs.moving) * (1 - air);
      const turn = Math.PI * 2;
      // 1 when the left foot is in front, -1 when it is behind.
      const a = Math.cos((legs.phase + 0.05) * turn) * go;
      // 1 in the middle of each foot's time on the floor.
      const over = Math.cos((legs.phase - legs.duty / 2) * turn * 2);
      const side = Math.cos((legs.phase - legs.duty / 2) * turn);
      const breath = Math.sin(t * 2.2), shift = Math.sin(t * 0.62) * still;
      const gazeY = this.gaze.yaw * (180 / Math.PI), gazeX = this.gaze.pitch * (180 / Math.PI);

      add("hips", [
        run * 9 + push.ahead * 5, a * (7 + run * 5) + still * 14, -this.lean * 9 - push.side * 5 + side * go * 3 + shift * 2.2,
        -side * go * 0.022 + shift * 0.035, -0.045 - go * 0.02 - run * 0.03 + go * (over * (0.018 - run * 0.066)) + breath * 0.004 * still + this.dip, run * 0.03,
      ]);
      add("body", [
        4 + run * 13 + push.ahead * 9 - v * 12 + breath * 1.1 * still - this.dip * 90 - air * 4, -a * (13 + run * 13) - still * 12 + gazeY * 0.22, -this.lean * 7 - push.side * 6 - side * go * 2.5 - shift * 2.4,
      ]);
      add("hood", [
        gazeX * 0.8 - run * 16 - push.ahead * 8 - v * 14 + breath * 0.8 + this.dip * 60, gazeY * 0.72 + a * (6 + run * 4) - still * 3, this.lean * 10 + shift * 1.5,
      ]);
      const g = this.glide * air, wave = Math.sin(t * 3.1);
      add("cloak", [2 + run * 4 + g * 30, 0, 0]);
      // Flying: leaning into the way ahead, one knee up, legs trailing.
      if (g > 0.01) {
        const on = Math.min(1, Math.hypot(legs.vel.x, legs.vel.z) / 6) * g;
        add("hips", [on * 34, 0, 0, 0, wave * 0.02 * g, 0]);
        add("body", [g * 4 + on * 6, 0, 0]);
        add("hood", [-on * 34 - g * 6, 0, 0]);
        add("armL", [g * 22 + on * 40, 0, -g * 16 + wave * 4 * g]);
        add("armR", [g * 22 + on * 40, 0, g * 16 - wave * 4 * g]);
        add("legL", [g * 46 - on * 6 + wave * 4 * g, 0, 0]);
        add("shinL", [-g * 24 + on * 6, 0, 0]);
        add("legR", [g * 10 + on * 16 - wave * 5 * g, 0, 0]);
        add("shinR", [-g * 20, 0, 0]);
        add("footL", [g * 26, 0, 0]);
        add("footR", [g * 22, 0, 0]);
      }
      const { blade, gun } = this.arms, swing = (22 + run * 26) * (1 - gun * 0.85 - blade * 0.35);
      if (blade > 0.01) {
        add("armR", [blade * -22, 0, blade * 12]);
        add("foreR", [blade * (run * 40 - 34), 0, 0]);
      }
      if (gun > 0.01) {
        add("body", [0, gun * 14, 0]);
        add("hood", [0, gun * -14, 0]);
        add("armR", [gun * 10, 0, gun * -8]);
        add("foreR", [gun * (run * 50 - 24), 0, 0]);
        add("armL", [gun * -40, 0, gun * 42]);
        add("foreL", [gun * (run * 50 + 6), 0, 0]);
      }
      const up = MathUtils.clamp(this.rise / 9, -1, 1);
      add("armL", [-8 + a * swing - run * 6 - v * 22 + breath * 1.2 * still - air * (26 + up * 26), 0, -9 - run * 7 - v * 18 - air * (34 - up * 14)]);
      add("armR", [-8 - a * swing - run * 6 - v * 34 - breath * 1.2 * still - air * (26 + up * 26), 0, 9 + run * 7 + v * 12 + air * (34 - up * 14)]);
      add("foreL", [-24 - run * 56 + a * (8 + run * 16) - v * 26 - air * 26 + breath * 2 * still, 0, 0]);
      add("foreR", [-24 - run * 56 - a * (8 + run * 16) - v * 10 - air * 26 - breath * 2 * still, 0, 0]);
      add("handL", [-8 - a * 14, 0, 4]);
      add("handR", [-8 + a * 14, 0, -4]);
      // In the air the legs tuck on the way up and reach for the ground on the way down.
      const high = MathUtils.smoothstep(up, -0.35, 0.6);
      add("legL", [(-34 - high * 62) * air, 0, -4 * air]);
      add("shinL", [(30 + high * 84) * air, 0, 0]);
      add("footL", [(14 + high * 14) * air, 0, 0]);
      add("legR", [(4 - high * 8) * air, 0, 4 * air]);
      add("shinR", [(30 + high * 62) * air, 0, 0]);
      add("footR", [(26 + high * 10) * air, 0, 0]);
    };
  }

  /** For the turntable and the title screen: stands still, already settled. */
  settle(): void {
    for (let i = 0; i < 90; i++) this.update(1 / 60, i / 60);
  }

  update(dt: number, t: number): void {
    const { root, legs } = this;
    this.voice = MathUtils.damp(this.voice, this.mouth, 14, dt);
    if (dt > 0) {
      const y = root.position.y - legs.floor, flying = y > 0.03 && !this.rig.legs;
      const rise = (y - this.height) / dt;
      if (this.height > 0.03 && y <= 0.03) this.dipping = Math.max(-3.4, Math.min(this.rise, 0) * 0.3);
      if (y > 0.03 && this.height <= 0.03) this.dipping = 0.8;
      this.rise = rise;
      this.height = y;
      this.air = MathUtils.damp(this.air, flying ? 1 : 0, flying ? 16 : 20, dt);
      const free = this.rig.playing ? 0 : 1;
      this.arms.blade = MathUtils.damp(this.arms.blade, this.wield === "melee" ? free : 0, 14, dt);
      this.arms.gun = MathUtils.damp(this.arms.gun, this.wield === "gun" ? free : 0, 14, dt);
      this.glide = MathUtils.damp(this.glide, this.flying ? 1 : 0, 8, dt);
      const h = dt / 4;
      for (let i = 0; i < 4; i++) {
        this.dipping += (-this.dip * 230 - this.dipping * 19) * h;
        this.dip = Math.max(-0.3, this.dip + this.dipping * h);
      }
      this.was.copy(legs.vel);
    }
    legs.walk(dt, this.rig.legs);
    if (dt > 0) {
      // Leaning into a start and back against a stop.
      const s = Math.sin(root.rotation.y), c = Math.cos(root.rotation.y);
      const ax = MathUtils.clamp((legs.vel.x - this.was.x) / dt / 40, -1, 1), az = MathUtils.clamp((legs.vel.z - this.was.z) / dt / 40, -1, 1);
      this.push.ahead = MathUtils.damp(this.push.ahead, ax * s + az * c, 9, dt);
      this.push.side = MathUtils.damp(this.push.side, ax * c - az * s, 9, dt);
      let yaw = 0, pitch = 0;
      if (this.look) {
        const x = this.look.x - root.position.x, z = this.look.z - root.position.z, far = Math.hypot(x, z);
        yaw = MathUtils.euclideanModulo(Math.atan2(x, z) - root.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
        // Nobody turns the head all the way round.
        yaw = Math.abs(yaw) > 2.1 ? 0 : MathUtils.clamp(yaw, -1.15, 1.15);
        pitch = -MathUtils.clamp(Math.atan2(this.look.y - root.position.y - 1.6, Math.max(far, 1)), -0.3, 0.55);
      }
      this.gaze.yaw = MathUtils.damp(this.gaze.yaw, yaw, 8, dt);
      this.gaze.pitch = MathUtils.damp(this.gaze.pitch, pitch, 8, dt);
    }
    this.rig.update(dt, t);
    if (this.sockets && legs.hold < 1) {
      // Attack clips supply thigh angles relative to the root. Their roots still ride the hips.
      const hips = this.rig.get("hips");
      for (const [thigh, offset] of this.sockets) thigh.position.copy(offset).applyQuaternion(hips.quaternion).add(hips.position);
    }
    if (this.eyes && this.smile && root.visible) {
      this.smile[0] = this.voice;
      // A hit lowers the eyelids. Speech holds them open between hits.
      const hurt = MathUtils.smoothstep(0.27 - this.eyes.position.y, 0, 0.011);
      const phase = (t + (this.rival ? 1.3 : 0)) % 3.73;
      const blink = (1 - MathUtils.smoothstep(Math.abs(phase - 3.5), 0.02, 0.095)) * (1 - MathUtils.smoothstep(this.voice, 0, 0.24));
      const shut = Math.max(hurt, blink);
      if (this.lids) this.lids[0] = shut;
      this.eyes.scale.y = MathUtils.lerp(1 + 0.18 * this.voice, this.lids ? 1 : 0.12, shut);
    }
    legs.solve();
    this.coat?.update(dt);
  }
}

/** Every outfit is built anew, so the old one has to leave the graphics card. Materials are shared and stay. */
export function freeBody(root: Object3D): void {
  root.traverse((o) => {
    if (o instanceof Mesh) o.geometry.dispose();
    if (o instanceof SkinnedMesh) o.skeleton.dispose();
  });
}
