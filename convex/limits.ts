import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { VOTES_A_DAY } from "../shared/requests";
import { components } from "./_generated/api";

/** Every paid call has three brakes: per player, per internet connection (a player key costs nothing to invent), and for the whole world. See mayUse in lib/network.ts. */
export const limits = new RateLimiter(components.rateLimiter, {
  forgePlayer: { kind: "token bucket", rate: 14, period: MINUTE, capacity: 18 },
  forgeWorld: { kind: "fixed window", rate: 6000, period: DAY, shards: 4 },
  forgeNetwork: { kind: "token bucket", rate: 1200, period: DAY, capacity: 200 },
  voicePlayer: { kind: "token bucket", rate: 4, period: MINUTE, capacity: 4 },
  voiceNetwork: { kind: "token bucket", rate: 300, period: DAY, capacity: 60 },
  voiceWorld: { kind: "fixed window", rate: 1500, period: DAY },
  /** Perfect dodges and parries of one player. More than a hand gets right, and all that a script can claim. */
  skillSeat: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 5 },
  duelPlayer: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 8 },
  runPlayer: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 6 },
  /** Starting matches and fights costs us only rows, so this one is generous: a whole school may play. */
  guestNetwork: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 120 },
  /** Matches with strangers left in the first seconds. Whoever collects those finds no strangers for a while. */
  abandonedNetwork: { kind: "token bucket", rate: 2, period: MINUTE, capacity: 20 },
  /** Letters of one seat, well above what an honest page sends. Positions are counted in moves.ts. */
  signalSeat: { kind: "token bucket", rate: 2, period: 1000, capacity: 8 },
  shoutPlayer: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  tapesPlayer: { kind: "token bucket", rate: 60, period: HOUR, capacity: 20 },
  tapesNetwork: { kind: "token bucket", rate: 400, period: DAY, capacity: 100 },
  tapesWorld: { kind: "fixed window", rate: 1500, period: DAY },
  turnPlayer: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 10 },
  turnNetwork: { kind: "token bucket", rate: 600, period: DAY, capacity: 100 },
  turnWorld: { kind: "fixed window", rate: 5000, period: DAY },
  votePlayer: { kind: "token bucket", rate: VOTES_A_DAY, period: DAY, capacity: VOTES_A_DAY },
  forgetPlayer: { kind: "token bucket", rate: 5, period: HOUR, capacity: 3 },
});
