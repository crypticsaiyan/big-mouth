/**
 * Nobody gets a big attack for free. The crowd has to want it first: it goes wild for a parry, for a dodge at the last
 * moment, for a finished combo, and a little for every hit. A full meter unlocks one big attack and starts again from
 * zero, and the second one of a match is harder to earn. There is no third. The meter survives the end of a round.
 */
export const HYPE = {
  full: 100,
  /** The second one takes this much more. */
  again: 1.6,
  most: 2,
  /** While the rival counts down, this part of the meter is enough to answer. */
  answer: 0.6,
  /** For a parry or a dodge at the last moment. */
  skill: 18,
  /** For breaking a countdown or the domain of the rival. */
  broke: 25,
  /** For a kick at the end of a full series of punches. */
  combo: 6,
  /** For the third and every further kind of attack in a row. */
  varied: 5,
  /** Per point of health the rival loses. */
  hurt: 0.3,
};

export interface Hype {
  points: number;
  /** Big attacks already spent in this match. */
  used: number;
}
export const CALM: Hype = { points: 0, used: 0 };

/** What a full meter means for the next big attack. */
export const goalOf = ({ used }: Hype): number => HYPE.full * (used ? HYPE.again : 1);
/** 0 to 1, for the meter on the screen. */
export const filled = (h: Hype): number => (h.used >= HYPE.most ? 0 : Math.min(1, h.points / goalOf(h)));
/** May somebody say a big one? `answering` while the rival counts down. */
export const unlocked = (h: Hype, answering = false): boolean => h.used < HYPE.most && h.points >= goalOf(h) * (answering ? HYPE.answer : 1);
export const cheer = (h: Hype, points: number): Hype => (h.used >= HYPE.most ? h : { ...h, points: Math.min(goalOf(h), h.points + Math.max(0, points)) });
export const spendHype = (h: Hype): Hype => ({ points: 0, used: h.used + 1 });
