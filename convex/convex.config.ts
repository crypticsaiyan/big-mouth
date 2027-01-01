import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";

const app = defineApp({
  httpPrefix: "/api",
  // Every key is optional: without one, that part of the show falls back instead of breaking.
  env: {
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    /** Another model of the AssemblyAI LLM gateway for new weapons. */
    FORGE_MODEL: v.optional(v.string()),
    /** Hot words from the news of the day. */
    FIRECRAWL_API_KEY: v.optional(v.string()),
    /** Bosses remember earlier fights. */
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    /** Both together: a Cloudflare TURN server for browsers that cannot reach each other directly. */
    TURN_KEY_ID: v.optional(v.string()),
    TURN_KEY_API_TOKEN: v.optional(v.string()),
    /** Failures and the daily job are reported here. */
    SENTRY_DSN: v.optional(v.string()),
    SENTRY_ENVIRONMENT: v.optional(v.string()),
  },
});

// Caps AI spend per player and per day.
app.use(rateLimiter);
// Serves the built game from <deployment>.convex.site.
app.use(staticHosting, { httpPrefix: "/" });

export default app;
