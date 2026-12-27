import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { seated } from "./lib/match";

const LARGEST = 600_000;

/** A place to put the photo of the losing character. Only players of a finished match get one. */
export const booth = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const { duel } = await seated(ctx, duelId, me);
    if (!duel.interviewId) throw new ConvexError("There is no interview.");
    return ctx.storage.generateUploadUrl();
  },
});

/** Hangs the photo on the interview: the picture on the wall. The first photo stays. */
export const hang = mutation({
  args: { duelId: v.id("duels"), me: v.string(), fileId: v.id("_storage") },
  handler: async (ctx, { duelId, me, fileId }) => {
    const { duel } = await seated(ctx, duelId, me);
    const interview = duel.interviewId && (await ctx.db.get("interviews", duel.interviewId));
    const file = await ctx.db.system.get("_storage", fileId);
    if (!interview || interview.portraitId || !file || file.size > LARGEST || file.contentType !== "image/jpeg") return;
    await ctx.db.patch("interviews", interview._id, { portraitId: fileId });
  },
});
