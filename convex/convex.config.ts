import { defineApp } from "convex/server";
import { v } from "convex/values";
import presence from "@convex-dev/presence/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";
import workflow from "@convex-dev/workflow/convex.config.js";

const app = defineApp({
  httpPrefix: "/api",
  // Every key is optional: without one, that part of the show falls back instead of breaking.
  env: {
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    /** Hot words from the news of the day. */
    FIRECRAWL_API_KEY: v.optional(v.string()),
    /** Bosses remember earlier fights. */
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    /** Failures and the daily job are reported here. */
    SENTRY_DSN: v.optional(v.string()),
    SENTRY_ENVIRONMENT: v.optional(v.string()),
  },
});

// Caps AI spend per player and per day.
app.use(rateLimiter);
// Runs each interview as a durable pipeline: write, speak, store.
app.use(workflow);
// Counts who is in the crowd right now.
app.use(presence);
// Serves the built game from <deployment>.convex.site.
app.use(staticHosting, { httpPrefix: "/" });

export default app;
