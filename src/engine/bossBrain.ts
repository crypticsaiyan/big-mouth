import type { BossId } from "../../shared/bosses";

/** Attacks that good feet get out of. */
export type Fair = "slam" | "sweep" | "toss" | "stomp" | "charge" | "leap";
/** Attacks that always arrive: something thrown that follows you, and a wave over the whole arena. */
export type Sure = "hunt" | "quake";
export type Move = Fair | Sure;
export const isSure = (m: Move): m is Sure => m === "hunt" || m === "quake";

/** When each move becomes dangerous and when it is over, in seconds. Matches the animation clips. */
export const MOVE_TIMING: Record<Move, { hit: number; total: number }> = {
  slam: { hit: 1.05, total: 1.75 },
  sweep: { hit: 1.13, total: 1.85 },
  toss: { hit: 0.95, total: 2.5 },
  stomp: { hit: 0.8, total: 2.5 },
  charge: { hit: 0.85, total: 2.4 },
  leap: { hit: 1.3, total: 2.0 },
  hunt: { hit: 0.95, total: 1.9 },
  quake: { hit: 0.8, total: 2.5 },
};

/** How far away a move makes sense, in meters from the boss. */
const RANGE: Record<Fair, [near: number, far: number]> = {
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
  likes: Partial<Record<Fair, number>>;
  /** Multiplies what its blows do. */
  strength: number;
  /** Slower to start and rarely chains: the boss for a first fight. */
  gentle?: boolean;
  /** What nobody dodges, and about how many seconds lie between two of them. */
  sure: { moves: readonly Sure[]; every: number };
}

export const TEMPER: Record<BossId, Temper> = {
  rustalot: { pace: 3.4, reach: 4.4, rest: 0.8, tempo: 1, likes: { slam: 3, sweep: 2, charge: 2, stomp: 1, toss: 1, leap: 0.6 }, strength: 0.85, gentle: true, sure: { moves: ["hunt"], every: 15 } },
  soup: { pace: 2.7, reach: 6, rest: 0.7, tempo: 1.02, likes: { stomp: 3, toss: 3, sweep: 2, slam: 1.5, leap: 1.6, charge: 0.6 }, strength: 1, sure: { moves: ["quake"], every: 15 } },
  champion: { pace: 4.4, reach: 4, rest: 0.5, tempo: 1.14, likes: { charge: 2.4, leap: 2.4, slam: 2.4, sweep: 2, toss: 1.4, stomp: 0.8 }, strength: 1.12, sure: { moves: ["hunt", "quake"], every: 17 } },
};

/** Decides what the boss does next from where you stand. Busier and more likely to chain moves as it gets hurt. */
export class BossBrain {
  private wait: number;
  private last: Move | null = null;
  private chain = 0;
  /** 1 or -1: which way it circles you. */
  circling = Math.random() < 0.5 ? 1 : -1;
  readonly temper: Temper;
  private readonly gentle: boolean;
  /** Seconds until the next attack that nobody dodges. */
  private sureIn: number;

  constructor(id: BossId) {
    this.temper = TEMPER[id];
    this.gentle = this.temper.gentle ?? false;
    this.wait = this.gentle ? 2.4 : 1.4;
    this.sureIn = this.temper.sure.every * 0.7;
  }

  /** Runs also while an attack plays. */
  tick(dt: number): void {
    this.sureIn -= dt;
  }

  /** `stage` is 0 fresh to 2 nearly beaten, `anger` counts gifts. */
  update(dt: number, stage: 0 | 1 | 2, anger: number, distance: number): Move | null {
    this.wait -= dt;
    if (this.wait > 0) return null;
    if (this.sureIn <= 0) {
      const { moves, every } = this.temper.sure;
      this.sureIn = every * (0.85 + Math.random() * 0.3);
      this.chain = 0;
      this.wait = this.temper.rest + 0.3;
      return (this.last = moves[Math.floor(Math.random() * moves.length)]!);
    }
    const options = (Object.keys(this.temper.likes) as Fair[]).filter((m) => distance >= RANGE[m][0] && distance <= RANGE[m][1]);
    const weigh = (m: Fair) => this.temper.likes[m]! * (m === this.last ? 0.35 : 1);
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
