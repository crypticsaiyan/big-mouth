import type { BossId } from "../../shared/bosses";

export type Move = "slam" | "sweep" | "toss" | "stomp" | "charge" | "leap";

/** When each move becomes dangerous and when it is over, in seconds. Matches the animation clips. */
export const MOVE_TIMING: Record<Move, { hit: number; total: number }> = {
  slam: { hit: 1.05, total: 1.75 },
  sweep: { hit: 1.13, total: 1.85 },
  toss: { hit: 0.95, total: 2.5 },
  stomp: { hit: 0.8, total: 2.5 },
  charge: { hit: 0.85, total: 2.4 },
  leap: { hit: 1.3, total: 2.0 },
};

/** How far away a move makes sense, in meters from the boss. */
const RANGE: Record<Move, [near: number, far: number]> = {
  slam: [0, 7.5], sweep: [0, 6.4], toss: [5, 30], stomp: [0, 12], charge: [7, 30], leap: [6, 18],
};

export interface Temper {
  /** Meters per second at a walk. Closes long gaps at a run. */
  pace: number;
  /** Where it likes to stand while it waits for an opening. */
  reach: number;
  /** Seconds between attacks when fresh. */
  rest: number;
  /** Speed of every animation. */
  tempo: number;
  likes: Partial<Record<Move, number>>;
}

export const TEMPER: Record<BossId, Temper> = {
  rustalot: { pace: 3.4, reach: 4.4, rest: 0.8, tempo: 1, likes: { slam: 3, sweep: 2, charge: 2, stomp: 1, toss: 1, leap: 0.6 } },
  soup: { pace: 2.7, reach: 6, rest: 0.7, tempo: 1.02, likes: { stomp: 3, toss: 3, sweep: 2, slam: 1.5, leap: 1.6, charge: 0.6 } },
  champion: { pace: 4.4, reach: 4, rest: 0.5, tempo: 1.14, likes: { charge: 2.4, leap: 2.4, slam: 2.4, sweep: 2, toss: 1.4, stomp: 0.8 } },
};

/** Decides what the boss does next from where you stand. Busier and more likely to chain moves as it gets hurt. */
export class BossBrain {
  private wait: number;
  private last: Move | null = null;
  private chain = 0;
  /** 1 or -1: which way it circles you. */
  circling = Math.random() < 0.5 ? 1 : -1;
  readonly temper: Temper;

  constructor(id: BossId, private gentle: boolean) {
    this.temper = TEMPER[id];
    this.wait = gentle ? 2.4 : 1.4;
  }

  /** `stage` is 0 fresh to 2 nearly beaten, `anger` counts gifts and an expired clock. */
  update(dt: number, stage: 0 | 1 | 2, anger: number, distance: number): Move | null {
    this.wait -= dt;
    if (this.wait > 0) return null;
    const options = (Object.keys(this.temper.likes) as Move[]).filter((m) => distance >= RANGE[m][0] && distance <= RANGE[m][1]);
    const weigh = (m: Move) => this.temper.likes[m]! * (m === this.last ? 0.35 : 1);
    let roll = Math.random() * options.reduce((sum, m) => sum + weigh(m), 0);
    const move = options.find((m) => (roll -= weigh(m)) <= 0) ?? options[0] ?? "toss";
    this.last = move;
    if (Math.random() < 0.4) this.circling *= -1;
    // Hurt or angry bosses do not stop after one swing.
    const eager = 0.12 + stage * 0.24 + anger * 0.12 - (this.gentle ? 0.1 : 0);
    if (this.chain < 2 && Math.random() < eager) {
      this.chain++;
      this.wait = 0.12;
    } else {
      this.chain = 0;
      this.wait = Math.max(0.35, this.temper.rest + (this.gentle ? 0.15 : 0) - stage * 0.25 - anger * 0.15 + Math.random() * 0.5);
    }
    return move;
  }

  delay(seconds: number): void {
    this.wait = Math.max(this.wait, seconds);
    this.chain = 0;
  }
}
