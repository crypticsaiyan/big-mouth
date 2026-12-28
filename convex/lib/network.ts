import { ConvexError } from "convex/values";
import type { ActionCtx, MutationCtx } from "../_generated/server";
import { networkOf } from "../../shared/requests";
import { limits } from "../limits";

/**
 * The connection a call came from, as the server sees it. Hashed with a secret, so no address is ever stored.
 * Without a salt of its own a caller gets the key of the AI service: whoever pays for AI has one, and it never leaves the server.
 */
export async function network(ctx: MutationCtx | ActionCtx, salt = process.env.ASSEMBLYAI_API_KEY ?? ""): Promise<string> {
  const { ip } = await ctx.meta.getRequestMetadata();
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt} ${ip ? networkOf(ip) : "unknown"}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The three brakes in front of a paid service: this player, this connection, the whole world. Work that a schedule starts
 * comes from no connection, and has been let in by the call that scheduled it.
 */
export async function mayUse(ctx: MutationCtx | ActionCtx, what: "forge" | "voice" | "tapes", me: string): Promise<boolean> {
  if (!(await limits.limit(ctx, `${what}Player`, { key: me })).ok) return false;
  const { ip } = await ctx.meta.getRequestMetadata();
  if (ip && !(await limits.limit(ctx, `${what}Network`, { key: await network(ctx) })).ok) return false;
  return (await limits.limit(ctx, `${what}World`)).ok;
}

/** Checks who wants to start something. There is no login, so this is a key the browser made up, and a limit per connection. */
export async function guest(ctx: MutationCtx, me: string): Promise<void> {
  if (me.length < 20 || me.length > 100) throw new ConvexError("Bad player key.");
  const { ip } = await ctx.meta.getRequestMetadata();
  if (ip) await limits.limit(ctx, "guestNetwork", { key: await network(ctx), throws: true });
}

/** May this connection yell or cheer once more? */
export async function crowdMay(ctx: MutationCtx): Promise<boolean> {
  const { ip } = await ctx.meta.getRequestMetadata();
  return !ip || (await limits.limit(ctx, "crowdNetwork", { key: await network(ctx) })).ok;
}
