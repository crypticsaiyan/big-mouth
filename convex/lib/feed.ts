import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

type Entry = Pick<Doc<"events">, "kind" | "text" | "by"> & { damage?: number };

/** Tells the crowd what just happened. Does nothing when nobody opened a room. */
export async function postEvent(ctx: MutationCtx, roomId: Id<"rooms"> | undefined, entry: Entry): Promise<void> {
  if (roomId) await ctx.db.insert("events", { roomId, ...entry });
}
