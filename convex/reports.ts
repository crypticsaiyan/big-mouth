import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { sendIssue } from "./lib/sentry";

/** Sends one failure to Sentry. A report that fails is no reason for another report. */
export const send = internalAction({
  args: { part: v.string(), message: v.string() },
  handler: async (_ctx, { part, message }) => sendIssue(part, message).catch(() => {}),
});

/** Something failed and the show goes on with its fallback. Reported in the background, so no player waits for it. */
export async function report(ctx: Pick<ActionCtx, "scheduler">, part: string, error: unknown): Promise<void> {
  const message = String(error).slice(0, 200);
  console.warn(`${part}: ${message}`);
  if (process.env.SENTRY_DSN) await ctx.scheduler.runAfter(0, internal.reports.send, { part, message });
}
