import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { BOT_NAMES } from "../shared/duel";
import { levelsFor, shuffled } from "../shared/level";
import { randomOutfit } from "../shared/outfit";
import { RUMBLE } from "../shared/rumble";
import { check, compact, player, start, wait, who } from "./lib/lobby";

async function begin(ctx: MutationCtx, duel: Doc<"duels">, lobby: Awaited<ReturnType<typeof compact>>) {
  if (!lobby.players.length) return ctx.db.patch("duels", duel._id, lobby);
  const names = shuffled(BOT_NAMES);
  const bots = levelsFor(RUMBLE.seats - lobby.players.length).map((level, i) => ({
    ...player({ me: `bot-${i}`, nickname: names[i]!, outfit: randomOutfit() }),
    level,
  }));
  await start(ctx, duel._id, [...lobby.players, ...bots], { networks: lobby.strangerNetworks });
}

/** Reading and filling the first waiting room in one transaction keeps exactly one open, even on simultaneous arrivals. */
export const find = mutation({
  args: who,
  handler: async (ctx, p) => {
    const network = await check(ctx, p.me, true);
    const duel = await ctx.db.query("duels").withIndex("by_rumble", (q) => q.eq("rumble", true).eq("state", "waiting")).first();
    if (duel) {
      const lobby = await compact(ctx, duel, p.me);
      if (!lobby.players.length || Date.now() >= duel.fillAt!) await begin(ctx, duel, lobby);
      else {
        const seat = lobby.players.length;
        await ctx.db.insert("seats", { duelId: duel._id, key: p.me, seat, rumble: true });
        lobby.players.push(player(p));
        lobby.strangerNetworks.push(network ?? "");
        if (lobby.players.length === RUMBLE.seats) await begin(ctx, duel, lobby);
        else await ctx.db.patch("duels", duel._id, lobby);
        return { duelId: duel._id, code: duel.code };
      }
    }
    return wait(ctx, p, "rumble", network);
  },
});

export const fill = internalMutation({
  args: { duelId: v.id("duels"), sure: v.optional(v.boolean()) },
  handler: async (ctx, { duelId, sure }): Promise<void> => {
    const duel = await ctx.db.get("duels", duelId);
    if (!duel?.rumble || duel.state !== "waiting" || Date.now() < duel.fillAt!) return;
    // Their browser may want to play against the bots by itself, see `withdraw` in duels.ts.
    if (duel.players.length === 1 && !sure) return void (await ctx.scheduler.runAfter(RUMBLE.aloneMs, internal.rumble.fill, { duelId, sure: true }));
    await begin(ctx, duel, await compact(ctx, duel));
  },
});
