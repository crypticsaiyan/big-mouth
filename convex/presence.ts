import { Presence } from "@convex-dev/presence";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { crowdMay } from "./lib/network";

/** Who is in the crowd right now. Rooms are the crowd codes, users are throwaway ids. */
const presence = new Presence(components.presence);

export const heartbeat = mutation({
  args: { roomId: v.string(), userId: v.string(), sessionId: v.string(), interval: v.number() },
  handler: async (ctx, { roomId, userId, sessionId, interval }) => {
    if (!(await crowdMay(ctx))) throw new ConvexError("Too many people on this connection.");
    return presence.heartbeat(ctx, roomId.slice(0, 8), userId.slice(0, 40), sessionId.slice(0, 60), Math.max(5000, interval));
  },
});

export const list = query({
  args: { roomToken: v.string() },
  handler: async (ctx, { roomToken }) => presence.list(ctx, roomToken),
});

export const disconnect = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, { sessionToken }) => presence.disconnect(ctx, sessionToken),
});

/** For the fighter's screen. */
export const headcount = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => (await presence.listRoom(ctx, code, true, 100)).length,
});
