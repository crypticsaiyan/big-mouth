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
  /** Perfect dodges and parries of one player. More than a hand can do, and all that a script can claim. */
  skillSeat: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 5 },
  duelPlayer: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 8 },
  runPlayer: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 6 },
  /** Starting matches, fights and rooms costs us only rows, so this one is generous: a whole school may play. */
  guestNetwork: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 120 },
  shoutPlayer: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 30 },
  /** Everybody who yells or cheers from one connection. */
  crowdNetwork: { kind: "token bucket", rate: 600, period: MINUTE, capacity: 200 },
  crowdShout: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 3 },
  crowdRoom: { kind: "token bucket", rate: 90, period: MINUTE, capacity: 30 },
  tapesPlayer: { kind: "token bucket", rate: 60, period: HOUR, capacity: 20 },
  tapesNetwork: { kind: "token bucket", rate: 400, period: DAY, capacity: 100 },
  tapesWorld: { kind: "fixed window", rate: 1500, period: DAY },
  votePlayer: { kind: "token bucket", rate: VOTES_A_DAY, period: DAY, capacity: VOTES_A_DAY },
  forgetPlayer: { kind: "token bucket", rate: 5, period: HOUR, capacity: 3 },
});
