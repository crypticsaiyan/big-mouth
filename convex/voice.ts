import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation } from "./_generated/server";
import { hasAssemblyAI, mintSpeechToken } from "./lib/assemblyai";
import { limits } from "./limits";

export const admit = internalMutation({
  args: { me: v.string() },
  handler: async (ctx, { me }) => (await limits.limit(ctx, "voicePlayer", { key: me })).ok && (await limits.limit(ctx, "voiceWorld")).ok,
});

/** Gives the browser a one-minute pass to open its own AssemblyAI streaming socket. */
export const token = action({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<string> => {
    if (!hasAssemblyAI()) throw new ConvexError("Voice is not set up yet. Typing works.");
    if (!(await ctx.runMutation(internal.voice.admit, { me }))) throw new ConvexError("Too many microphones at once. Type for a moment.");
    return mintSpeechToken();
  },
});
