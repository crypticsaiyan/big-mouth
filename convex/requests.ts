import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { isDecent } from "../shared/decency";
import { cleanShout, ideaKey, titleOf } from "../shared/idea";
import { hasOwnMove, networkOf, PER_NETWORK, sameRequest } from "../shared/requests";
import { senseOf } from "../shared/sense";
import { limits } from "./limits";

type Answer = { status: "counted" | "already" | "known" | "crowded"; name: string } | { status: "refused" | "nonsense" | "play first" | "enough" };

const played = async (ctx: Pick<QueryCtx, "db">, me: string) => (await ctx.db.query("regulars").withIndex("by_player", (q) => q.eq("playerKey", me)).first()) !== null;
const ballotOf = (ctx: Pick<QueryCtx, "db">, request: Doc<"requests">, me: string) => ctx.db.query("ballots").withIndex("by_voter", (q) => q.eq("requestId", request._id).eq("playerKey", me)).first();

/** The connection a call came from, as the server sees it. Hashed with a secret of the request, so no address is stored. */
async function network(ctx: MutationCtx, salt: string): Promise<string> {
  const { ip } = await ctx.meta.getRequestMetadata();
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt} ${ip ? networkOf(ip) : "unknown"}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Counts one vote. There is no login, so a key alone proves nothing: whoever votes has finished a real match, votes once
 * for a move, a few times a day, and shares a small allowance with everybody on the same connection. All of it is
 * decided in this transaction, and the page has no say in the number.
 */
async function count(ctx: MutationCtx, request: Doc<"requests">, me: string): Promise<Answer> {
  const { name } = request;
  if (await ballotOf(ctx, request, me)) return { status: "already", name };
  const from = await network(ctx, request.salt);
  const near = await ctx.db.query("ballots").withIndex("by_network", (q) => q.eq("requestId", request._id).eq("network", from)).take(PER_NETWORK);
  if (near.length >= PER_NETWORK) return { status: "crowded", name };
  if (!(await limits.limit(ctx, "votePlayer", { key: me })).ok) return { status: "enough" };
  await ctx.db.insert("ballots", { requestId: request._id, playerKey: me, network: from });
  await ctx.db.patch("requests", request._id, { votes: request.votes + 1 });
  return { status: "counted", name };
}

function check(me: string) {
  if (me.length < 20) throw new ConvexError("Bad player key.");
}

/** Asks for a move. Somebody had the same wish before? Then this is a vote for it. */
export const ask = mutation({
  args: { me: v.string(), text: v.string() },
  handler: async (ctx, { me, text }): Promise<Answer> => {
    check(me);
    const said = text.slice(0, 80), idea = cleanShout(said), key = ideaKey(idea);
    if (key.length < 2 || !isDecent(said)) return { status: "refused" };
    if (senseOf(said) === "nonsense") return { status: "nonsense" };
    if (hasOwnMove(idea)) return { status: "known", name: titleOf(idea) };
    if (!(await played(ctx, me))) return { status: "play first" };
    const known = (await ctx.db.query("requests").withIndex("by_key", (q) => q.eq("key", key)).first())
      ?? (await ctx.db.query("requests").withIndex("by_votes").order("desc").take(200)).find((r) => sameRequest(r.key, key));
    if (known) return count(ctx, known, me);
    if (!(await limits.check(ctx, "votePlayer", { key: me })).ok) return { status: "enough" };
    const id = await ctx.db.insert("requests", { key, name: titleOf(idea), votes: 0, salt: Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join("") });
    return count(ctx, (await ctx.db.get("requests", id))!, me);
  },
});

export const vote = mutation({
  args: { me: v.string(), requestId: v.id("requests") },
  handler: async (ctx, { me, requestId }): Promise<Answer> => {
    check(me);
    const request = await ctx.db.get("requests", requestId);
    if (!request) return { status: "refused" };
    if (hasOwnMove(request.name)) return { status: "known", name: request.name };
    return (await played(ctx, me)) ? count(ctx, request, me) : { status: "play first" };
  },
});

/** What everybody can see: the most wanted moves, and those that were built. */
export const board = query({
  args: { me: v.string() },
  handler: async (ctx, { me }) => {
    const all = await ctx.db.query("requests").withIndex("by_votes").order("desc").take(80);
    const wanted = all.filter((r) => !hasOwnMove(r.name)).slice(0, 6);
    return {
      played: await played(ctx, me),
      wanted: await Promise.all(wanted.map(async (r) => ({ id: r._id, name: r.name, votes: r.votes, mine: (await ballotOf(ctx, r, me)) !== null }))),
      built: all.filter((r) => hasOwnMove(r.name)).slice(0, 4).map((r) => r.name),
    };
  },
});

/**
 * For whoever builds the moves: `npx convex run requests:tally`. Few networks or many votes within minutes smell of one
 * person with many browsers.
 */
export const tally = internalQuery({
  args: {},
  handler: async (ctx) => {
    const wanted = (await ctx.db.query("requests").withIndex("by_votes").order("desc").take(60)).filter((r) => !hasOwnMove(r.name)).slice(0, 20);
    return Promise.all(wanted.map(async ({ _id, name, votes }) => {
      const ballots = await ctx.db.query("ballots").withIndex("by_voter", (q) => q.eq("requestId", _id)).take(400);
      const times = ballots.map((b) => b._creationTime).sort((a, b) => a - b);
      return { name, votes, networks: new Set(ballots.map((b) => b.network)).size, first: new Date(times[0] ?? 0).toISOString(), last: new Date(times.at(-1) ?? 0).toISOString() };
    }));
  },
});
