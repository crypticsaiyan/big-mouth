import { ConvexError, v } from "convex/values";
import { WorkflowManager } from "@convex-dev/workflow";
import { components, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { hasAssemblyAI, speak } from "./lib/assemblyai";
import { CAST, castPlayer } from "./lib/casting";
import { postEvent } from "./lib/feed";
import { openInterview } from "./lib/pressRoom";
import { bump } from "./lib/totals";
import { bossValidator } from "./lib/validators";
import { limits } from "./limits";
import { ownRun } from "./runs";

const workflow = new WorkflowManager(components.workflow);

/**
 * The interview pipeline. Each step is saved as it finishes, so a restart in the middle never asks for the same voice
 * twice. The player sees the script and hears the voice as soon as those steps land.
 */
export const produce = workflow.define({ args: { interviewId: v.id("interviews") } }).handler(async (step, { interviewId }): Promise<void> => {
  await step.runAction(internal.script.write, { interviewId }, { retry: true });
  let note = "";
  try {
    await step.runAction(internal.interviews.record, { interviewId }, { retry: { maxAttempts: 2, initialBackoffMs: 300, base: 2 } });
  } catch {
    note = "They lost their voice. Subtitles only.";
  }
  await step.runMutation(internal.interviews.settle, { interviewId, ...(note && { note }) });
});

const voiceOf = (i: Doc<"interviews">) => (i.bossId ? CAST[i.bossId] : castPlayer(i.loser?.nickname ?? ""));

/** Called on the final blow. One interview per boss per run, however often the button is pressed. */
export const request = mutation({
  args: { runId: v.id("runs"), me: v.string(), bossId: bossValidator },
  handler: async (ctx, { runId, me, bossId }) => {
    const run = await ownRun(ctx, runId, me);
    const existing = await ctx.db.query("interviews").withIndex("by_run", (q) => q.eq("runId", runId).eq("bossId", bossId)).unique();
    if (existing) return existing._id;
    const shots = await ctx.db.query("shots").withIndex("by_run", (q) => q.eq("runId", runId)).order("desc").take(3);
    if (!shots.some((s) => s.final && s.bossId === bossId)) throw new ConvexError("That boss is still standing.");
    await limits.limit(ctx, "interviewPlayer", { key: me, throws: true });
    await limits.limit(ctx, "interviewWorld", { throws: true });
    const interviewId = await openInterview(ctx, { runId, bossId, nickname: run.nickname });
    await bump(ctx, "knockouts");
    await postEvent(ctx, run.roomId, { kind: "won", text: bossId, by: run.nickname });
    return interviewId;
  },
});

/** Live view for the player: subtitles, then the voice, as each one arrives. */
export const watch = query({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }) => {
    const i = await ctx.db.get("interviews", interviewId);
    if (!i) return null;
    return {
      stage: i.stage, lines: i.lines, mentioned: i.mentioned, writer: i.writer, seconds: i.seconds ?? null, note: i.note ?? null,
      audioUrl: i.audioId ? await ctx.storage.getUrl(i.audioId) : null,
    };
  },
});

/** Speaks the script in the boss's voice and stores the audio. */
export const record = internalAction({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }): Promise<void> => {
    if (!hasAssemblyAI()) throw new Error("No voice key");
    const { text, voiceId } = await ctx.runQuery(internal.interviews.spoken, { interviewId });
    const { audio, seconds } = await speak(text, voiceId);
    const audioId = await ctx.storage.store(audio);
    await ctx.runMutation(internal.interviews.voiced, { interviewId, audioId, seconds });
  },
});

export const spoken = internalQuery({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }) => {
    const i = await ctx.db.get("interviews", interviewId);
    if (!i) throw new Error("Interview is gone");
    return { text: i.lines.join(" "), voiceId: voiceOf(i) };
  },
});

export const voiced = internalMutation({
  args: { interviewId: v.id("interviews"), audioId: v.id("_storage"), seconds: v.number() },
  handler: async (ctx, { interviewId, ...patch }) => ctx.db.patch("interviews", interviewId, { ...patch, listed: true }),
});

/** Everything there will be is there. The 3D character performs it, and a note says what is missing. */
export const settle = internalMutation({
  args: { interviewId: v.id("interviews"), note: v.optional(v.string()) },
  handler: async (ctx, { interviewId, note }) => ctx.db.patch("interviews", interviewId, { stage: "puppet", ...(note && { note }) }),
});
