/**
 * Stopped time does one thing: it stops time. For a few seconds only the person who said it moves. The rival, what the
 * rival has thrown, the crowd and the clock of the round stand still. It hurts nobody. What happens in it is up to the hands.
 */
export const STOP_MS = 4500;
/** The color drains out of the world first, and nobody moves. */
export const STOP_INTRO_MS = 900;

export interface Halt {
  /** The seat that still moves. */
  by: number;
  from: number;
  until: number;
}
export const standsStill = (halt: Halt | null | undefined, now: number): halt is Halt => !!halt && now >= halt.from && now < halt.until;
/** Is this seat one of the things that stand still? */
export const halted = (halt: Halt | null | undefined, seat: number, now: number): boolean => standsStill(halt, now) && halt.by !== seat;

/** Milliseconds a round has really run. `idle` is the sum of all stops, the one still to come included. */
export function elapsed(round: { since: number; idle?: number; halt?: Halt | null }, now: number): number {
  const { since, idle = 0, halt } = round;
  return now - since - idle + (halt ? halt.until - Math.min(halt.until, Math.max(halt.from, now)) : 0);
}
