import type { Clip, Pose } from "./rig";

/** The body language of the real fighting moves. "R" is the hand that strikes. Contact times match src/engine/weapons/moves/plays.ts. */

const DASH = {
  hips: [20, 26, 0, 0, -0.12, 0], body: [26, 34, 0], hood: [-34, -46, 0], armR: [34, 0, 24], foreR: [-96, 0, 0], armL: [-64, 0, 14], foreL: [-60, 0, 0],
  legL: [-66, 0, 0], shinL: [64, 0, 0], legR: [46, 0, 0], shinR: [34, 0, 0], footR: [30, 0, 0],
} satisfies Pose;
/** Both feet wide on the floor. */
const WIDE = { stepL: [0, 0, 0, 0, 0, 0.24], stepR: [0, 0, 0, 0, 0, -0.26] } satisfies Pose;
const JAB_R = { hips: [10, -34, 0, 0, -0.16, 0.08], body: [14, -44, 0], hood: [-18, 66, 0], armR: [-92, 0, -8], foreR: [22, 0, 0], armL: [-20, 0, -8], foreL: [-104, 0, 0] } satisfies Pose;
const JAB_L = { hips: [10, 34, 0, 0, -0.16, 0.08], body: [14, 44, 0], hood: [-18, -66, 0], armL: [-92, 0, 8], foreL: [22, 0, 0], armR: [-20, 0, 8], foreR: [-104, 0, 0] } satisfies Pose;
const LUNGE_LEGS = { legL: [-62, 0, 0], shinL: [52, 0, 0], legR: [50, 0, 0], shinR: [10, 0, 0], footR: [34, 0, 0] } satisfies Pose;

export const strikeClips = {
  /** Forearms crossed for a blink, then both thrown open. */
  parry: {
    keys: [
      [0.05, { hips: [4, 0, 0, 0, -0.14, -0.06], body: [10, 18, 0], hood: [-8, -18, 0], armR: [-86, 0, -30], foreR: [-70, 0, 0], armL: [-80, 0, 30], foreL: [-78, 0, 0], ...WIDE }, "snap"],
      [0.22, { hips: [4, 0, 0, 0, -0.16, -0.04], body: [8, 14, 0], hood: [-8, -14, 0], armR: [-90, 0, -34], foreR: [-66, 0, 0], armL: [-84, 0, 34], foreL: [-74, 0, 0], ...WIDE }],
      [0.34, { hips: [0, 0, 0, 0, -0.1, 0.04], body: [-10, -16, 0], hood: [-4, 12, 0], armR: [-64, 0, 52], foreR: [-16, 0, 0], armL: [-50, 0, -46], foreL: [-24, 0, 0], ...WIDE }, "out"],
    ],
    release: 0.24,
  },
  /** With a blade in the hand: across, back again, and down over the head. The feet stay free. */
  slashA: {
    keys: [
      [0.09, { hips: [2, 24, 0, 0, -0.1, -0.04], body: [2, 52, 0], hood: [-4, -64, 0], armR: [-116, 0, 58], foreR: [-62, 0, 0], armL: [-34, 0, 8], foreL: [-50, 0, 0] }, "out"],
      [0.2, { hips: [10, -28, 0, 0, -0.16, 0.12], body: [22, -52, 0], hood: [-16, 72, 0], armR: [-66, 0, -54], foreR: [14, 0, 0], armL: [26, 0, -38], foreL: [-50, 0, 0] }, "in"],
      [0.34, { hips: [10, -32, 0, 0, -0.16, 0.12], body: [22, -60, 0], hood: [-16, 80, 0], armR: [-56, 0, -64], foreR: [4, 0, 0], armL: [28, 0, -38], foreL: [-50, 0, 0] }, "out"],
    ],
    release: 0.18,
  },
  slashB: {
    keys: [
      [0.09, { hips: [6, -26, 0, 0, -0.12, 0], body: [14, -58, 0], hood: [-10, 72, 0], armR: [-60, 0, -66], foreR: [-40, 0, 0], armL: [20, 0, -30], foreL: [-50, 0, 0] }, "out"],
      [0.2, { hips: [2, 26, 0, 0, -0.12, 0.12], body: [4, 48, 0], hood: [-6, -62, 0], armR: [-84, 0, 56], foreR: [14, 0, 0], armL: [-10, 0, -26], foreL: [-60, 0, 0] }, "in"],
      [0.34, { hips: [2, 30, 0, 0, -0.12, 0.12], body: [2, 54, 0], hood: [-6, -68, 0], armR: [-90, 0, 72], foreR: [8, 0, 0], armL: [-10, 0, -26], foreL: [-60, 0, 0] }, "out"],
    ],
    release: 0.18,
  },
  chop: {
    keys: [
      [0.2, { hips: [-8, 8, 0, 0, 0.02, -0.06], body: [-24, 12, 0], hood: [8, -14, 0], armR: [-192, 0, -8], foreR: [-62, 0, 0], armL: [-178, 0, 18], foreL: [-66, 0, 0] }, "out"],
      [0.36, { hips: [20, -6, 0, 0, -0.28, 0.16], body: [44, -10, 0], hood: [-38, 12, 0], armR: [-52, 0, -10], foreR: [10, 0, 0], armL: [-50, 0, 14], foreL: [0, 0, 0] }, "in"],
      [0.54, { hips: [20, -6, 0, 0, -0.3, 0.16], body: [46, -10, 0], hood: [-40, 12, 0], armR: [-46, 0, -10], foreR: [6, 0, 0], armL: [-44, 0, 14], foreL: [0, 0, 0] }, "out"],
    ],
    release: 0.24,
  },
  thrust: {
    keys: [
      [0.09, { hips: [2, 34, 0, 0, -0.14, -0.1], body: [8, 44, 0], hood: [-8, -66, 0], armR: [30, 0, 10], foreR: [-96, 0, 0], armL: [-70, 0, 10], foreL: [-30, 0, 0] }, "out"],
      [0.2, { hips: [10, -30, 0, 0, -0.2, 0.2], body: [18, -40, 0], hood: [-16, 62, 0], armR: [-90, 0, -8], foreR: [22, 0, 0], armL: [24, 0, -40], foreL: [-40, 0, 0] }, "snap"],
      [0.34, { hips: [10, -30, 0, 0, -0.2, 0.2], body: [18, -40, 0], hood: [-16, 62, 0], armR: [-88, 0, -8], foreR: [18, 0, 0], armL: [24, 0, -40], foreL: [-40, 0, 0] }],
    ],
    release: 0.2,
  },
  /** Something thrown from the wrist: a star, a knife. */
  flick: {
    keys: [
      [0.05, { body: [8, 34, 0], hood: [-6, -40, 0], armR: [-96, 0, 34], foreR: [-96, 0, 0] }, "out"],
      [0.13, { hips: [6, -14, 0, 0, -0.1, 0.06], body: [14, -30, 0], hood: [-12, 40, 0], armR: [-86, 0, -20], foreR: [12, 0, 0], armL: [16, 0, -20] }, "snap"],
      [0.24, { body: [12, -28, 0], hood: [-10, 38, 0], armR: [-78, 0, -24], foreR: [6, 0, 0], armL: [16, 0, -20] }],
    ],
    release: 0.2,
  },
  /** Empty hands: left, right, hook. The feet stay free. */
  jabL: { keys: [[0.05, { hips: [4, -10, 0, 0, -0.1, 0], body: [8, -20, 0], hood: [-8, 24, 0], armL: [-40, 0, 6], foreL: [-116, 0, 0], armR: [-34, 0, 4], foreR: [-108, 0, 0] }, "out"], [0.12, JAB_L, "snap"], [0.22, JAB_L]], release: 0.16 },
  jabR: { keys: [[0.05, { hips: [4, 10, 0, 0, -0.1, 0], body: [8, 24, 0], hood: [-8, -28, 0], armR: [-40, 0, -6], foreR: [-116, 0, 0], armL: [-34, 0, -4], foreL: [-108, 0, 0] }, "out"], [0.12, JAB_R, "snap"], [0.22, JAB_R]], release: 0.16 },
  hook: {
    keys: [
      [0.07, { hips: [6, -26, 0, 0, -0.16, 0], body: [12, -46, 0], hood: [-10, 60, 0], armL: [-60, 0, -58], foreL: [-84, 0, 0], armR: [-30, 0, 4], foreR: [-112, 0, 0] }, "out"],
      [0.15, { hips: [10, 36, 0, 0, -0.18, 0.12], body: [16, 58, 0], hood: [-16, -76, 0], armL: [-88, 0, 26], foreL: [-62, 0, 0], armR: [-20, 0, 8], foreR: [-108, 0, 0] }, "snap"],
      [0.28, { hips: [10, 40, 0, 0, -0.18, 0.12], body: [16, 66, 0], hood: [-16, -82, 0], armL: [-80, 0, 40], foreL: [-66, 0, 0], armR: [-20, 0, 8], foreR: [-108, 0, 0] }, "out"],
    ],
    release: 0.18,
  },
  /** The end of the series: knee up, then the whole sole. */
  boot: {
    legs: true,
    keys: [
      [0.1, { hips: [-6, 10, 0, 0, 0, 0], body: [14, 10, 0], hood: [-10, -14, 0], armR: [-20, 0, 30], foreR: [-80, 0, 0], armL: [-40, 0, -24], foreL: [-80, 0, 0], legR: [-100, 0, 0], shinR: [118, 0, 0], legL: [6, 0, 0], shinL: [14, 0, 0] }, "out"],
      [0.24, { hips: [-26, -22, 0, 0, -0.04, 0.16], body: [-10, 14, 0], hood: [22, 10, 0], armR: [26, 0, 50], foreR: [-30, 0, 0], armL: [-10, 0, -56], foreL: [-40, 0, 0], legR: [-72, 0, 0], shinR: [2, 0, 0], footR: [-24, 0, 0], legL: [30, 0, 0], shinL: [16, 0, 0] }, "snap"],
      [0.42, { hips: [-26, -24, 0, 0, -0.04, 0.16], body: [-10, 16, 0], hood: [22, 10, 0], armR: [30, 0, 54], foreR: [-30, 0, 0], armL: [-6, 0, -60], foreL: [-40, 0, 0], legR: [-70, 0, 0], shinR: [6, 0, 0], footR: [-24, 0, 0], legL: [30, 0, 0], shinL: [16, 0, 0] }, "linear"],
    ],
    release: 0.24,
  },
  /** Both palms, get away from me. */
  shove: {
    keys: [
      [0.07, { hips: [2, 0, 0, 0, -0.12, -0.06], body: [6, 0, 0], armL: [-40, 0, 14], armR: [-40, 0, -14], foreL: [-110, 0, 0], foreR: [-110, 0, 0] }, "out"],
      [0.15, { hips: [14, 0, 0, 0, -0.18, 0.18], body: [24, 0, 0], hood: [-22, 0, 0], armL: [-90, 0, 12], armR: [-90, 0, -12], foreL: [18, 0, 0], foreR: [18, 0, 0], handL: [-60, 0, 0], handR: [-60, 0, 0] }, "snap"],
      [0.32, { hips: [10, 0, 0, 0, -0.16, 0.14], body: [20, 0, 0], hood: [-18, 0, 0], armL: [-86, 0, 12], armR: [-86, 0, -12], foreL: [14, 0, 0], foreR: [14, 0, 0], handL: [-60, 0, 0], handR: [-60, 0, 0] }],
    ],
    release: 0.22,
  },
  /** Out of the air, fist first, one knee up. */
  dive: {
    legs: true,
    keys: [
      [0.1, { hips: [-10, 0, 0], body: [-26, 20, 0], hood: [10, -20, 0], armR: [-190, 0, -6], foreR: [-50, 0, 0], armL: [10, 0, -60], legL: [-80, 0, 0], shinL: [110, 0, 0], legR: [20, 0, 0], shinR: [60, 0, 0] }, "out"],
      [0.26, { hips: [50, -10, 0], body: [22, -20, 0], hood: [-60, 20, 0], armR: [-120, 0, -6], foreR: [6, 0, 0], armL: [50, 0, -50], legL: [-50, 0, 0], shinL: [100, 0, 0], legR: [30, 0, 0], shinR: [20, 0, 0] }, "in"],
      [0.62, { hips: [40, -14, 0, 0, -0.42, 0], body: [50, -26, 0], hood: [-60, 34, 0], armR: [-60, 0, -6], foreR: [20, 0, 0], armL: [50, 0, -56], legL: [-104, 0, 0], shinL: [100, 0, 0], legR: [26, 0, 0], shinR: [70, 0, 0] }, "out"],
    ],
    release: 0.26,
  },
  /** Something good goes through the whole body: curl up, then burst open. */
  empower: {
    keys: [
      [0.16, { hips: [10, 0, 0, 0, -0.26, 0], body: [34, 0, 0], hood: [24, 0, 0], armL: [-46, 0, 24], armR: [-46, 0, -24], foreL: [-112, 0, 0], foreR: [-112, 0, 0], ...WIDE }, "out"],
      [0.36, { hips: [-4, 0, 0, 0, 0.02, 0], body: [-22, 0, 0], hood: [-26, 0, 0], armL: [20, 0, -58], armR: [20, 0, 58], foreL: [-46, 0, 0], foreR: [-46, 0, 0], ...WIDE }, "back"],
      [0.74, { hips: [-3, 0, 0, 0, -0.02, 0], body: [-18, 0, 0], hood: [-22, 0, 0], armL: [16, 0, -50], armR: [16, 0, 50], foreL: [-52, 0, 0], foreR: [-52, 0, 0], ...WIDE }],
    ],
    release: 0.26,
  },
  /** Guard up, weight on the back foot. */
  stance: {
    keys: [
      [0.14, { hips: [4, 26, 0, 0, -0.16, -0.06], body: [12, 30, 0], hood: [-10, -46, 0], armR: [-26, 0, 18], foreR: [-112, 0, 0], armL: [-66, 0, 4], foreL: [-74, 0, 0], ...WIDE }, "out"],
      [2.2, { hips: [4, 34, 0, 0, -0.24, -0.12], body: [16, 40, 0], hood: [-12, -58, 0], armR: [8, 0, 24], foreR: [-118, 0, 0], armL: [-72, 0, 2], foreL: [-66, 0, 0], ...WIDE }, "out"],
    ],
    release: 0.2,
  },
  punch: { legs: true, keys: [[0.1, DASH, "out"], [0.25, DASH, "linear"], [0.33, { ...JAB_R, ...LUNGE_LEGS }, "snap"], [0.52, { ...JAB_R, ...LUNGE_LEGS }, "linear"]], release: 0.2 },
  uppercut: {
    legs: true,
    keys: [
      [0.22, { ...DASH, hips: [26, 36, 0, 0, -0.34, 0], body: [40, 40, 0], armR: [16, 0, 14], foreR: [-84, 0, 0] }, "out"],
      [0.38, { hips: [-14, -30, 0, 0, 0.06, 0], body: [-26, -36, 0], hood: [-26, 40, 0], armR: [-176, 0, -10], foreR: [6, 0, 0], armL: [20, 0, -26], foreL: [-70, 0, 0], legL: [-54, 0, 0], shinL: [96, 0, 0], legR: [14, 0, 0], shinR: [10, 0, 0], footR: [44, 0, 0] }, "snap"],
      [0.62, { hips: [-16, -40, 0, 0, 0.06, 0], body: [-28, -40, 0], hood: [-30, 44, 0], armR: [-180, 0, -12], foreR: [0, 0, 0], armL: [24, 0, -30], foreL: [-60, 0, 0], legL: [-60, 0, 0], shinL: [104, 0, 0], legR: [16, 0, 0], shinR: [20, 0, 0], footR: [44, 0, 0] }, "linear"],
    ],
    release: 0.22,
  },
  kick: {
    legs: true,
    keys: [
      [0.2, { hips: [-6, 20, 0, 0, 0.02, 0], body: [18, 10, 0], hood: [-12, -30, 0], armR: [-20, 0, 40], foreR: [-60, 0, 0], armL: [-50, 0, -34], foreL: [-60, 0, 0], legR: [-94, 0, 0], shinR: [116, 0, 0], legL: [-58, 0, 0], shinL: [106, 0, 0] }, "out"],
      [0.36, { hips: [-52, -46, 0, 0, -0.06, 0.1], body: [-6, 20, 0], hood: [38, 30, 0], armR: [30, 0, 60], foreR: [-20, 0, 0], armL: [-10, 0, -66], foreL: [-30, 0, 0], legR: [-62, 0, 0], shinR: [2, 0, 0], footR: [-22, 0, 0], legL: [-46, 0, 0], shinL: [122, 0, 0], footL: [30, 0, 0] }, "snap"],
      [0.54, { hips: [-54, -50, 0, 0, -0.06, 0.1], body: [-6, 22, 0], hood: [40, 32, 0], armR: [34, 0, 64], foreR: [-20, 0, 0], armL: [-6, 0, -70], foreL: [-30, 0, 0], legR: [-64, 0, 0], shinR: [4, 0, 0], footR: [-22, 0, 0], legL: [-50, 0, 0], shinL: [126, 0, 0], footL: [30, 0, 0] }, "linear"],
    ],
    release: 0.22,
  },
  flurry: {
    legs: true,
    keys: [
      [0.2, { ...DASH }, "out"],
      ...Array.from({ length: 9 }, (_, i) => [0.28 + i * 0.068, { ...(i % 2 ? JAB_L : JAB_R), ...LUNGE_LEGS }, "out"] as [number, Pose, "out"]),
      [0.98, { ...DASH, ...LUNGE_LEGS, armR: [30, 0, 40], foreR: [-120, 0, 0] }, "out"],
      [1.06, { ...JAB_R, ...LUNGE_LEGS }, "snap"],
      [1.24, { ...JAB_R, ...LUNGE_LEGS }, "linear"],
    ],
    release: 0.22,
  },
  slam: {
    legs: true,
    keys: [
      [0.2, { hips: [-10, 0, 0], body: [-20, 0, 0], hood: [10, 0, 0], armL: [-176, 0, 14], armR: [-176, 0, -14], foreL: [-50, 0, 0], foreR: [-50, 0, 0], legL: [-70, 0, 0], shinL: [100, 0, 0], legR: [20, 0, 0], shinR: [70, 0, 0] }, "out"],
      [0.46, { hips: [-16, 0, 0], body: [-32, 0, 0], hood: [22, 0, 0], armL: [-200, 0, 16], armR: [-200, 0, -16], foreL: [-60, 0, 0], foreR: [-60, 0, 0], legL: [-84, 0, 0], shinL: [112, 0, 0], legR: [-40, 0, 0], shinR: [104, 0, 0] }, "linear"],
      [0.6, { hips: [30, 0, 0, 0, -0.36, 0], body: [58, 0, 0], hood: [-44, 0, 0], armL: [-58, 0, 10], armR: [-58, 0, -10], foreL: [14, 0, 0], foreR: [14, 0, 0], legL: [-104, 0, 0], shinL: [104, 0, 0], legR: [16, 0, 0], shinR: [80, 0, 0], footR: [40, 0, 0] }, "in"],
      [0.86, { hips: [30, 0, 0, 0, -0.38, 0], body: [60, 0, 0], hood: [-46, 0, 0], armL: [-56, 0, 10], armR: [-56, 0, -10], foreL: [14, 0, 0], foreR: [14, 0, 0], legL: [-104, 0, 0], shinL: [104, 0, 0], legR: [16, 0, 0], shinR: [80, 0, 0], footR: [40, 0, 0] }, "linear"],
    ],
    release: 0.26,
  },
  spin: {
    legs: true,
    keys: [
      [0.16, { hips: [0, 90, 0, 0, -0.1, 0], body: [10, 20, 0], armL: [-40, 0, -40], armR: [-40, 0, 40], legL: [-30, 0, 0], shinL: [60, 0, 0], legR: [-20, 0, 20], shinR: [60, 0, 0] }, "in"],
      [0.94, { hips: [6, -1080, 0, 0, 0.1, 0], body: [0, -20, 0], hood: [0, 0, 0], armL: [-20, 0, -86], armR: [-20, 0, 86], foreL: [10, 0, 0], foreR: [10, 0, 0], legL: [-8, 0, 0], shinL: [30, 0, 0], legR: [-14, 0, 86], shinR: [4, 0, 0], footR: [-10, 0, 0] }, "linear"],
    ],
    release: 0.24,
  },
  tackle: {
    legs: true,
    keys: [
      [0.12, { ...DASH, hips: [34, 40, 0, 0, -0.24, 0], body: [36, 34, 0], hood: [-60, -60, 0] }, "out"],
      [0.38, { hips: [40, -46, 0, 0, -0.24, 0], body: [30, -28, 0], hood: [-54, 60, 0], armR: [-60, 0, -40], foreR: [-116, 0, 0], armL: [30, 0, -30], foreL: [-60, 0, 0], legL: [-78, 0, 0], shinL: [70, 0, 0], legR: [44, 0, 0], shinR: [20, 0, 0], footR: [30, 0, 0] }, "in"],
      [0.56, { hips: [30, -50, 0, 0, -0.2, 0], body: [24, -30, 0], hood: [-46, 60, 0], armR: [-60, 0, -40], foreR: [-116, 0, 0], armL: [30, 0, -30], foreL: [-60, 0, 0], legL: [-70, 0, 0], shinL: [66, 0, 0], legR: [40, 0, 0], shinR: [20, 0, 0], footR: [30, 0, 0] }, "linear"],
    ],
    release: 0.22,
  },
  /** Two cuts: down across the body, then back up. */
  cut: {
    legs: true,
    keys: [
      [0.2, { ...DASH, body: [10, 56, 0], hood: [-20, -64, 0], armR: [-158, 0, 44], foreR: [-50, 0, 0] }, "out"],
      [0.33, { hips: [14, -34, 0, 0, -0.18, 0.06], body: [30, -54, 0], hood: [-24, 74, 0], armR: [-54, 0, -56], foreR: [12, 0, 0], armL: [24, 0, -40], foreL: [-60, 0, 0], ...LUNGE_LEGS }, "in"],
      [0.44, { hips: [14, -40, 0, 0, -0.2, 0.06], body: [30, -62, 0], hood: [-24, 80, 0], armR: [-44, 0, -64], foreR: [0, 0, 0], armL: [24, 0, -40], foreL: [-60, 0, 0], ...LUNGE_LEGS }, "out"],
      [0.56, { hips: [-4, 30, 0, 0, -0.06, 0.08], body: [-10, 46, 0], hood: [-4, -60, 0], armR: [-126, 0, 66], foreR: [14, 0, 0], armL: [20, 0, -30], foreL: [-60, 0, 0], ...LUNGE_LEGS }, "in"],
      [0.74, { hips: [-4, 34, 0, 0, -0.06, 0.08], body: [-12, 50, 0], hood: [-4, -64, 0], armR: [-134, 0, 72], foreR: [10, 0, 0], armL: [20, 0, -30], foreL: [-60, 0, 0], ...LUNGE_LEGS }, "out"],
    ],
    release: 0.24,
  },
  /** One cut on the spot that sends the air flying. */
  sweep: {
    keys: [
      [0.13, { hips: [10, -26, 0, 0, -0.2, 0.14], body: [18, -56, 0], hood: [-12, 70, 0], armR: [-76, 0, -62], foreR: [18, 0, 0], armL: [30, 0, -44], foreL: [-50, 0, 0], ...WIDE }, "snap"],
      [0.44, { hips: [10, -30, 0, 0, -0.2, 0.14], body: [18, -62, 0], hood: [-12, 76, 0], armR: [-70, 0, -70], foreR: [14, 0, 0], armL: [34, 0, -48], foreL: [-50, 0, 0], ...WIDE }, "out"],
    ],
    release: 0.28,
  },
  /** One arm straight at the rival, side on. */
  aim: {
    keys: [
      [0.12, { hips: [0, -30, 0, 0, -0.08, 0], body: [2, -34, 0], hood: [-2, 60, 0], armR: [-86, 0, 22], foreR: [22, 0, 0], armL: [16, 0, -10], foreL: [-60, 0, 0], ...WIDE }, "out"],
      [3, { hips: [0, -30, 0, 0, -0.1, 0], body: [2, -34, 0], hood: [-2, 60, 0], armR: [-86, 0, 22], foreR: [22, 0, 0], armL: [16, 0, -10], foreL: [-60, 0, 0], ...WIDE }],
    ],
    release: 0.24,
  },
  /** A long gun at the hip, both hands on it. */
  hip: {
    keys: [
      [0.12, { hips: [4, 14, 0, 0, -0.16, -0.04], body: [10, 16, 0], hood: [-8, -28, 0], armR: [2, 0, -4], foreR: [-46, 0, 0], armL: [-44, 0, 34], foreL: [-16, 0, 0], ...WIDE }, "out"],
      [3, { hips: [4, 14, 0, 0, -0.18, -0.06], body: [8, 16, 0], hood: [-8, -28, 0], armR: [4, 0, -4], foreR: [-48, 0, 0], armL: [-42, 0, 34], foreL: [-18, 0, 0], ...WIDE }],
    ],
    release: 0.24,
  },
  /** The bow is up and the string is at the cheek. */
  draw: {
    keys: [
      [0.18, { hips: [0, 50, 0, 0, -0.06, 0], body: [0, 34, 0], hood: [0, -80, 0], armL: [-88, 0, -34], foreL: [22, 0, 0], armR: [-84, 0, 0], foreR: [-40, 0, 0], ...WIDE }, "out"],
      [2.4, { hips: [0, 56, 0, 0, -0.1, -0.02], body: [-4, 38, 0], hood: [2, -88, 0], armL: [-88, 0, -40], foreL: [24, 0, 0], armR: [-86, 0, 58], foreR: [-118, 0, 0], ...WIDE }, "out"],
    ],
    release: 0.3,
  },
  /** Power gathers between two hands at the hip. */
  gather: {
    keys: [
      [0.2, { hips: [4, 34, 0, 0, -0.2, -0.08], body: [18, 34, 0], hood: [-14, -62, 0], armR: [22, 0, 6], foreR: [-86, 0, 0], armL: [-30, 0, 52], foreL: [-64, 0, 0], ...WIDE }, "out"],
      [2.4, { hips: [4, 42, 0, 0, -0.3, -0.12], body: [22, 40, 0], hood: [-16, -72, 0], armR: [30, 0, 8], foreR: [-92, 0, 0], armL: [-28, 0, 56], foreL: [-70, 0, 0], ...WIDE }, "out"],
    ],
    release: 0.25,
  },
  /** And leaves with both palms. */
  push: {
    keys: [
      [0.08, { hips: [12, -10, 0, 0, -0.24, 0.18], body: [22, -10, 0], hood: [-20, 16, 0], armL: [-88, 0, 16], armR: [-88, 0, -16], foreL: [20, 0, 0], foreR: [20, 0, 0], handL: [-60, 0, 0], handR: [-60, 0, 0], ...WIDE }, "snap"],
      [1.2, { hips: [8, -8, 0, 0, -0.22, 0.12], body: [16, -8, 0], hood: [-14, 14, 0], armL: [-86, 0, 16], armR: [-86, 0, -16], foreL: [18, 0, 0], foreR: [18, 0, 0], handL: [-60, 0, 0], handR: [-60, 0, 0], ...WIDE }],
    ],
    release: 0.3,
  },
  /** One hand to the sky. */
  invoke: {
    keys: [
      [0.2, { hips: [0, 16, 0, 0, -0.04, 0], body: [-14, 14, 0], hood: [-26, -20, 0], armR: [-172, 0, 10], foreR: [10, 0, 0], armL: [10, 0, -36], foreL: [-60, 0, 0], ...WIDE }, "back"],
      [2.4, { hips: [0, 20, 0, 0, -0.02, 0], body: [-18, 18, 0], hood: [-32, -26, 0], armR: [-178, 0, 6], foreR: [14, 0, 0], armL: [16, 0, -42], foreL: [-60, 0, 0], ...WIDE }],
    ],
    release: 0.25,
  },
  /** The hand comes down and points: there. */
  command: {
    keys: [
      [0.12, { hips: [8, -26, 0, 0, -0.2, 0.12], body: [20, -30, 0], hood: [-16, 46, 0], armR: [-80, 0, -4], foreR: [20, 0, 0], armL: [30, 0, -40], foreL: [-60, 0, 0], ...WIDE }, "snap"],
      [0.6, { hips: [6, -24, 0, 0, -0.18, 0.1], body: [16, -28, 0], hood: [-14, 44, 0], armR: [-82, 0, -4], foreR: [18, 0, 0], armL: [28, 0, -38], foreL: [-60, 0, 0], ...WIDE }],
    ],
    release: 0.3,
  },
  /** A fist into the floor. */
  ground: {
    keys: [
      [0.12, { hips: [34, -20, 0, 0, -0.5, 0.1], body: [56, -26, 0], hood: [-60, 40, 0], armR: [-42, 0, -6], foreR: [22, 0, 0], armL: [44, 0, -40], foreL: [-30, 0, 0], stepL: [0, 0, 0, 0, 0, 0.36], stepR: [0, 0, 0, 0, 0, -0.34] }, "in"],
      [0.62, { hips: [34, -20, 0, 0, -0.52, 0.1], body: [58, -26, 0], hood: [-62, 40, 0], armR: [-42, 0, -6], foreR: [22, 0, 0], armL: [48, 0, -44], foreL: [-30, 0, 0], stepL: [0, 0, 0, 0, 0, 0.36], stepR: [0, 0, 0, 0, 0, -0.34] }, "linear"],
    ],
    release: 0.32,
  },
  /** Everything out of the lungs. */
  roar: {
    keys: [
      [0.1, { hips: [16, 0, 0, 0, -0.24, 0.12], body: [30, 0, 0], hood: [-38, 0, 0], armL: [44, 0, -44], armR: [44, 0, 44], foreL: [-36, 0, 0], foreR: [-36, 0, 0], ...WIDE }, "snap"],
      [1.1, { hips: [14, 0, 0, 0, -0.26, 0.1], body: [28, 0, 0], hood: [-38, 0, 0], armL: [48, 0, -50], armR: [48, 0, 50], foreL: [-36, 0, 0], foreR: [-36, 0, 0], ...WIDE }],
    ],
    release: 0.3,
  },
  /** Arms crossed behind a wall of light. */
  block: {
    keys: [
      [0.1, { hips: [6, 0, 0, 0, -0.22, -0.06], body: [18, 0, 0], hood: [2, 0, 0], armL: [-74, 0, 44], armR: [-74, 0, -44], foreL: [-88, 0, 0], foreR: [-88, 0, 0], ...WIDE }, "back"],
      [0.8, { hips: [6, 0, 0, 0, -0.24, -0.08], body: [18, 0, 0], hood: [2, 0, 0], armL: [-76, 0, 44], armR: [-76, 0, -44], foreL: [-90, 0, 0], foreR: [-90, 0, 0], ...WIDE }],
    ],
    release: 0.3,
  },
} satisfies Record<string, Clip>;
