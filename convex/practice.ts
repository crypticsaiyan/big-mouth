import { v } from "convex/values";
import { mutation, type MutationCtx } from "./_generated/server";
import { cleanShout, ideaKey } from "../shared/idea";
import { REAL_MATCH } from "../shared/requests";
import { RUMBLE } from "../shared/rumble";
import { file } from "./lib/reel";
import { guest } from "./lib/network";
import { fromShelf } from "./lib/shelf";
import { bump } from "./lib/totals";
import { limits } from "./limits";

/** Words of one match that are looked up again. */
const MOST = 16;

/** Only what the armory knows, so no page can write a sentence of its own into the memory. */
async function real(ctx: MutationCtx, words: { said: string; hurts: boolean }[]) {
  const found = new Map<string, boolean>();
  for (const word of words.slice(0, MOST)) {
    const shout = cleanShout(word.said), key = ideaKey(shout);
    if (key.length > 1 && !found.has(key) && (await fromShelf(ctx, key, shout, word.said))) found.set(key, word.hurts);
  }
  return found;
}

/** A match against bots begins. It runs in the browser of the player, see src/net/home, so this and `done` are all that the server hears of it. */
export const begin = mutation({
  args: { me: v.string() },
  handler: async (ctx, { me }) => {
    await guest(ctx, me);
    await limits.limit(ctx, "duelPlayer", { key: me, throws: true });
    await bump(ctx, "games");
    return ctx.db.insert("practices", { playerKey: me });
  },
});

/** The end of it. The page may claim what it likes about the result, which counts for nobody else. Only the time and the words are checked, because whoever has played a real match may vote. */
export const done = mutation({
  args: { me: v.string(), id: v.id("practices"), won: v.boolean(), words: v.array(v.object({ said: v.string(), hurts: v.boolean() })), knockouts: v.number() },
  handler: async (ctx, { me, id, won, words, knockouts }) => {
    const row = await ctx.db.get("practices", id);
    if (row?.playerKey !== me) return;
    await ctx.db.delete("practices", id);
    const kos = Math.min(RUMBLE.seats - 1, Math.max(0, Math.floor(knockouts)));
    if (kos) await bump(ctx, "knockouts", kos);
    const known = await real(ctx, words);
    await file(ctx, me, id, "another player", won, [...known].flatMap(([key, hurts]) => (hurts ? [key] : [])));
    if (Date.now() - row._creationTime < REAL_MATCH.ms || known.size < REAL_MATCH.words) return;
    const regular = await ctx.db.query("regulars").withIndex("by_player", (q) => q.eq("playerKey", me)).first();
    if (!regular) await ctx.db.insert("regulars", { playerKey: me });
  },
});
