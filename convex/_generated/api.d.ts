/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as armory from "../armory.js";
import type * as crons from "../crons.js";
import type * as crowd from "../crowd.js";
import type * as duelAils from "../duelAils.js";
import type * as duelBlows from "../duelBlows.js";
import type * as duelClash from "../duelClash.js";
import type * as duelItems from "../duelItems.js";
import type * as duelWords from "../duelWords.js";
import type * as duels from "../duels.js";
import type * as forge from "../forge.js";
import type * as headshots from "../headshots.js";
import type * as hotWords from "../hotWords.js";
import type * as interviews from "../interviews.js";
import type * as lib_aftermath from "../lib/aftermath.js";
import type * as lib_arm from "../lib/arm.js";
import type * as lib_assemblyai from "../lib/assemblyai.js";
import type * as lib_bigOnes from "../lib/bigOnes.js";
import type * as lib_casting from "../lib/casting.js";
import type * as lib_design from "../lib/design.js";
import type * as lib_feed from "../lib/feed.js";
import type * as lib_fightLog from "../lib/fightLog.js";
import type * as lib_firecrawl from "../lib/firecrawl.js";
import type * as lib_match from "../lib/match.js";
import type * as lib_pressRoom from "../lib/pressRoom.js";
import type * as lib_reel from "../lib/reel.js";
import type * as lib_sentry from "../lib/sentry.js";
import type * as lib_shelf from "../lib/shelf.js";
import type * as lib_supermemory from "../lib/supermemory.js";
import type * as lib_totals from "../lib/totals.js";
import type * as lib_validators from "../lib/validators.js";
import type * as lib_verdict from "../lib/verdict.js";
import type * as limits from "../limits.js";
import type * as moves from "../moves.js";
import type * as presence from "../presence.js";
import type * as reports from "../reports.js";
import type * as runs from "../runs.js";
import type * as script from "../script.js";
import type * as signals from "../signals.js";
import type * as sweep from "../sweep.js";
import type * as tapes from "../tapes.js";
import type * as voice from "../voice.js";
import type * as wall from "../wall.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  armory: typeof armory;
  crons: typeof crons;
  crowd: typeof crowd;
  duelAils: typeof duelAils;
  duelBlows: typeof duelBlows;
  duelClash: typeof duelClash;
  duelItems: typeof duelItems;
  duelWords: typeof duelWords;
  duels: typeof duels;
  forge: typeof forge;
  headshots: typeof headshots;
  hotWords: typeof hotWords;
  interviews: typeof interviews;
  "lib/aftermath": typeof lib_aftermath;
  "lib/arm": typeof lib_arm;
  "lib/assemblyai": typeof lib_assemblyai;
  "lib/bigOnes": typeof lib_bigOnes;
  "lib/casting": typeof lib_casting;
  "lib/design": typeof lib_design;
  "lib/feed": typeof lib_feed;
  "lib/fightLog": typeof lib_fightLog;
  "lib/firecrawl": typeof lib_firecrawl;
  "lib/match": typeof lib_match;
  "lib/pressRoom": typeof lib_pressRoom;
  "lib/reel": typeof lib_reel;
  "lib/sentry": typeof lib_sentry;
  "lib/shelf": typeof lib_shelf;
  "lib/supermemory": typeof lib_supermemory;
  "lib/totals": typeof lib_totals;
  "lib/validators": typeof lib_validators;
  "lib/verdict": typeof lib_verdict;
  limits: typeof limits;
  moves: typeof moves;
  presence: typeof presence;
  reports: typeof reports;
  runs: typeof runs;
  script: typeof script;
  signals: typeof signals;
  sweep: typeof sweep;
  tapes: typeof tapes;
  voice: typeof voice;
  wall: typeof wall;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  workflow: import("@convex-dev/workflow/_generated/component.js").ComponentApi<"workflow">;
  presence: import("@convex-dev/presence/_generated/component.js").ComponentApi<"presence">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
