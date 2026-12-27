import { start as startWorkflow } from "@convex-dev/workflow";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

type Subject = Pick<Doc<"interviews">, "nickname" | "runId" | "bossId" | "duelId" | "loser">;

/** Sends a loser to the reporters and starts the pipeline: script, then voice. */
export async function openInterview(ctx: MutationCtx, subject: Subject): Promise<Id<"interviews">> {
  const interviewId = await ctx.db.insert("interviews", { ...subject, stage: "writing", lines: [], mentioned: [], writer: "template", listed: false, votes: 0, flags: 0 });
  const workflowId = await startWorkflow(ctx, internal.interviews.produce, { interviewId });
  await ctx.db.patch("interviews", interviewId, { workflowId });
  return interviewId;
}
