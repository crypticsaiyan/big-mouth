import { v } from "convex/values";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { limits } from "./limits";

/** Three different players flagging an interview takes it off the wall. */
const FLAGS_TO_HIDE = 3;

async function card(ctx: QueryCtx, i: Doc<"interviews">) {
  return {
    id: i._id, bossId: i.bossId ?? null, loser: i.loser ?? null, nickname: i.nickname, lines: i.lines, mentioned: i.mentioned, votes: i.votes, seconds: i.seconds ?? 0, at: i._creationTime,
    portraitUrl: i.portraitId ? await ctx.storage.getUrl(i.portraitId) : null,
    audioUrl: i.audioId ? await ctx.storage.getUrl(i.audioId) : null,
  };
}

/** The public interview wall, angriest first or newest first. */
export const list = query({
  args: { sort: v.union(v.literal("angriest"), v.literal("newest")) },
  handler: async (ctx, { sort }) => {
    const rows =
      sort === "angriest"
        ? await ctx.db.query("interviews").withIndex("by_listed_votes", (q) => q.eq("listed", true)).order("desc").take(24)
        : await ctx.db.query("interviews").withIndex("by_listed", (q) => q.eq("listed", true)).order("desc").take(24);
    return Promise.all(rows.map((i) => card(ctx, i)));
  },
});

/** One vote per player per interview, and a second press takes it back. */
export const vote = mutation({
  args: { interviewId: v.id("interviews"), me: v.string(), kind: v.union(v.literal("angry"), v.literal("flag")) },
  handler: async (ctx, { interviewId, me, kind }) => {
    if (me.length < 20) return;
    await limits.limit(ctx, "vote", { key: me, throws: true });
    const interview = await ctx.db.get("interviews", interviewId);
    if (!interview) return;
    const mine = await ctx.db.query("votes").withIndex("by_interview", (q) => q.eq("interviewId", interviewId).eq("playerKey", me).eq("kind", kind)).unique();
    if (mine) await ctx.db.delete("votes", mine._id);
    else await ctx.db.insert("votes", { interviewId, playerKey: me, kind });
    const change = mine ? -1 : 1;
    if (kind === "angry") await ctx.db.patch("interviews", interviewId, { votes: interview.votes + change });
    else await ctx.db.patch("interviews", interviewId, { flags: interview.flags + change, listed: interview.flags + change < FLAGS_TO_HIDE });
  },
});

export const myVotes = query({
  args: { me: v.string(), ids: v.array(v.id("interviews")) },
  handler: async (ctx, { me, ids }) => {
    const rows = await Promise.all(
      ids.slice(0, 24).map((id) => ctx.db.query("votes").withIndex("by_interview", (q) => q.eq("interviewId", id).eq("playerKey", me).eq("kind", "angry")).unique()),
    );
    return rows.flatMap((r) => (r ? [r.interviewId] : []));
  },
});
