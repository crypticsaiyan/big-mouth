/**
 * The royal rumble: six people in one ring, one life each, and whoever stands last wins. All six share one list of spent
 * words. Whoever is missing when the bell rings is played by a bot. Server and browser both run this file.
 */
export const RUMBLE = {
  seats: 6,
  /** From the first player in the lobby until bots take the empty places. */
  waitMs: 20_000,
  /** Somebody who is still alone then may go on without the server. This is how long it waits for them to say so. */
  aloneMs: 2000,
  /** The part of a hit that gets through to somebody. Five rivals hit more often than one. */
  takes: 0.75,
  /** A word is meant for one rival. Whoever else stands where it lands feels this part of it. */
  splash: 0.5,
  /** Health for whoever knocks somebody out. */
  prize: 20,
  /** Somebody who hurt you this long ago still gets the knockout when a fire or the fence finishes it. */
  creditMs: 8000,
};

/** "1st", "2nd", "3rd", "4th". */
export const ordinal = (n: number): string => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
