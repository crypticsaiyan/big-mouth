import { DAY, HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { VOTES_A_DAY } from "../shared/requests";
import { components } from "./_generated/api";

/** Every paid call has two brakes: one per player, one for the whole world. */
export const limits = new RateLimiter(components.rateLimiter, {
  forgePlayer: { kind: "token bucket", rate: 14, period: MINUTE, capacity: 18 },
  forgeWorld: { kind: "fixed window", rate: 6000, period: DAY, shards: 4 },
  voicePlayer: { kind: "token bucket", rate: 4, period: MINUTE, capacity: 4 },
  voiceWorld: { kind: "fixed window", rate: 1500, period: DAY },
  duelPlayer: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 8 },
  runPlayer: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 6 },
  crowdShout: { kind: "token bucket", rate: 20, period: MINUTE, capacity: 3 },
  crowdRoom: { kind: "token bucket", rate: 90, period: MINUTE, capacity: 30 },
  tapesWorld: { kind: "fixed window", rate: 1500, period: DAY },
  votePlayer: { kind: "token bucket", rate: VOTES_A_DAY, period: DAY, capacity: VOTES_A_DAY },
  forgetPlayer: { kind: "token bucket", rate: 5, period: HOUR, capacity: 3 },
});
