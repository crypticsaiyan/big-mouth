import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation } from "./_generated/server";
import { mayUse } from "./lib/network";
import { refusal } from "./lib/refusal";
import { report } from "./reports";

/** Longer than any match. */
const TTL_S = 4 * 60 * 60;

export interface Relay { urls: string[]; username?: string; credential?: string }

export const admit = internalMutation({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<boolean> => me.length >= 20 && me.length <= 100 && mayUse(ctx, "turn", me),
});

/**
 * Addresses of a Cloudflare TURN server for two browsers whose networks forbid a direct line. Movement then goes through
 * Cloudflare, faster and for free, and not through this database. Without a key nobody gets any, and `moves.ts` carries it.
 */
export const servers = action({
  args: { me: v.string() },
  handler: async (ctx, { me }): Promise<Relay[]> => {
    const id = process.env.TURN_KEY_ID, token = process.env.TURN_KEY_API_TOKEN;
    if (!id || !token || !(await ctx.runMutation(internal.turn.admit, { me }))) return [];
    try {
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: TTL_S }),
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) throw await refusal("turn", res);
      return ((await res.json()) as { iceServers: Relay[] }).iceServers.filter((s) => s.username && s.credential).map(({ urls, username, credential }) => ({ urls, username, credential }));
    } catch (error) {
      await report(ctx, "turn", error);
      return [];
    }
  },
});
