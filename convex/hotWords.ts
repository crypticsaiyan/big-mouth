import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, query, type ActionCtx, type QueryCtx } from "./_generated/server";
import { cheerful, HOT_COUNT, HOT_PROMPT, hotFacts, NEWSROOM, readHot, type HotWord } from "../shared/hotWords";
import { ideaKey } from "../shared/idea";
import { isBig } from "../shared/power";
import { ask, hasAssemblyAI } from "./lib/assemblyai";
import { design } from "./lib/design";
import { hasFirecrawl, headlines } from "./lib/firecrawl";
import { checkIn } from "./lib/sentry";
import { hotWordValidator } from "./lib/validators";
import { report } from "./reports";

/** Every day, soon after midnight. Used by crons.ts and by the alarm in Sentry. */
export const DAILY = "5 0 * * *";
const TOPICS = ["animals news today", "space and astronomy news", "robots news", "storm weather news"];
/** Nobody waits for this one, so it may be bigger than the model that designs weapons. */
const MODEL = "gemma-4-31b";
const TRIES = 3,
  RETRY_MS = 10 * 60 * 1000;

/**
 * Reads the news of the day with Firecrawl, lets the AI pick words that can fight, and builds a weapon for each before
 * anybody needs it. When it fails, the words of yesterday stay hot.
 */
export const pick = internalAction({
  args: { attempt: v.optional(v.number()) },
  handler: async (ctx, { attempt = 1 }): Promise<string[]> => {
    if (!hasFirecrawl() || !hasAssemblyAI()) return [];
    try {
      const found = (await Promise.all(TOPICS.map((topic) => headlines(topic, 10)))).flat().filter(cheerful);
      const news = found.filter((h, i) => found.findIndex((other) => other.url === h.url) === i).slice(0, 30);
      const text = await ask({
        model: MODEL,
        system: HOT_PROMPT,
        user: hotFacts(news),
        maxTokens: 400,
        temperature: 0.4,
        timeoutMs: 20_000,
      });
      const words: HotWord[] = [];
      for (const hot of readHot(text, news)) {
        if (words.length === HOT_COUNT) break;
        const made = await design(ctx, { key: ideaKey(hot.attack), shout: hot.attack, said: hot.attack, inventor: NEWSROOM }, true);
        // Only what everybody can say at any time: real attacks that need no countdown.
        if (typeof made !== "string" && made.source === "forged" && !isBig(made.recipe)) words.push(hot);
      }
      if (words.length < 3) throw new Error(`Only ${words.length} usable words in ${news.length} headlines`);
      await ctx.runMutation(internal.hotWords.save, { words });
      // The words are saved. An alarm that cannot be reached is no reason to pick them again.
      await tell(ctx, "ok");
      return words.map((w) => w.attack);
    } catch (error) {
      await report(ctx, "hot words", error);
      if (attempt < TRIES) await ctx.scheduler.runAfter(RETRY_MS, internal.hotWords.pick, { attempt: attempt + 1 });
      else await tell(ctx, "error");
      return [];
    }
  },
});

const tell = (ctx: ActionCtx, how: "ok" | "error") => checkIn("hot-words", DAILY, how).catch((error) => report(ctx, "check-in", error));

export const save = internalMutation({
  args: { words: v.array(hotWordValidator) },
  handler: async (ctx, { words }) => void (await ctx.db.insert("hotWords", { words })),
});

/** The newest set counts until there is a newer one. */
export const latest = async (ctx: Pick<QueryCtx, "db">): Promise<HotWord[]> =>
  (await ctx.db.query("hotWords").order("desc").first())?.words ?? [];

export const today = query({ args: {}, handler: latest });
