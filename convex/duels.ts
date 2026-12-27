import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { safeNickname } from "../shared/decency";
import { ahead, BOT_NAMES, FULL, GONE_MS, LAST_WORD_MS, READY_MS, ROUND_SECONDS, WAITING_MS } from "../shared/duel";
import { elapsed, standsStill } from "../shared/halt";
import { STRUGGLE } from "../shared/struggle";
import { CALM } from "../shared/hype";
import { MANA } from "../shared/mana";
import { randomOutfit, type Outfit } from "../shared/outfit";
import { endRound, fighting, lastCall, seated, seatOf, struggling } from "./lib/match";
import { over } from "./lib/verdict";
import { bump } from "./lib/totals";
import { outfitValidator } from "./lib/validators";
import { limits } from "./limits";

const who = { me: v.string(), nickname: v.string(), outfit: outfitValidator };
/** More patience with a host who is somewhere else when the friend arrives. */
const AWAY_MS = 8000;
const LETTERS = "BCDFGHJKMNPQRTVWXZ";
// A rematch has no public invitation. Reserve a prefix outside the friend alphabet.
const REMATCH = "S";

const player = (p: { me: string; nickname: string; outfit: Outfit }) => ({ key: p.me, nickname: safeNickname(p.nickname), outfit: p.outfit, hp: FULL, kos: 0, seenAt: Date.now() });

async function wait(ctx: MutationCtx, p: { me: string; nickname: string; outfit: Outfit }, kind: "find" | "host" | "again"): Promise<{ duelId: Id<"duels">; code: string }> {
  let code = "";
  const prefix = kind === "again" ? REMATCH : "";
  do code = prefix + Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
  while (await ctx.db.query("duels").withIndex("by_code", (q) => q.eq("code", code)).first());
  const duelId = await ctx.db.insert("duels", { code, open: kind === "find", state: "waiting", bot: false, players: [player(p)], usedKeys: [], round: 1, since: Date.now() });
  return { duelId, code };
}

async function check(ctx: MutationCtx, me: string): Promise<void> {
  if (me.length < 20) throw new ConvexError("Bad player key.");
  await limits.limit(ctx, "duelPlayer", { key: me, throws: true });
}

const goneAt = (players: Doc<"duels">["players"]) => Math.min(...players.map((p) => p.seenAt)) + GONE_MS + 1;

async function start(ctx: MutationCtx, duelId: Id<"duels">, players: Doc<"duels">["players"], bot = false) {
  await ctx.db.patch("duels", duelId, { open: false, bot, state: "live", players, since: Date.now() + READY_MS });
  await ctx.scheduler.runAt(goneAt(players), internal.duels.clock, { duelId });
  if (!bot) await bump(ctx, "duels");
}

/** Takes the longest waiting player as the rival, or waits to be found. One transaction, so nobody is ever matched twice. */
export const find = mutation({
  args: who,
  handler: async (ctx, p) => {
    await check(ctx, p.me);
    // If the whole front of the queue is stale, try fresh arrivals without sweeping the table.
    const batch = 10;
    for (const order of ["asc", "desc"] as const) {
      const waiting = await ctx.db.query("duels").withIndex("by_open", (q) => q.eq("open", true)).order(order).take(batch);
      if (order === "desc") waiting.reverse();
      for (const duel of waiting) {
        const host = duel.players[0]!;
        if (host.key === p.me || host.seenAt < Date.now() - WAITING_MS) {
          await ctx.db.patch("duels", duel._id, { open: false, state: "over" });
          continue;
        }
        await start(ctx, duel._id, [host, player(p)]);
        return { duelId: duel._id, code: duel.code };
      }
      if (waiting.length < batch) break;
    }
    return wait(ctx, p, "find");
  },
});

/** A private match. The code goes to a friend. */
export const host = mutation({
  args: who,
  handler: async (ctx, p) => {
    await check(ctx, p.me);
    return wait(ctx, p, "host");
  },
});

export const join = mutation({
  args: { ...who, code: v.string() },
  handler: async (ctx, { code, ...p }) => {
    const duel = await ctx.db.query("duels").withIndex("by_code", (q) => q.eq("code", code.trim().toUpperCase())).first();
    // Coming back to the same seat does not cost another match.
    if (duel && seatOf(duel, p.me) >= 0) return duel.state === "over" ? null : { duelId: duel._id, code: duel.code };
    await check(ctx, p.me);
    if (duel?.state !== "waiting" || duel.code.startsWith(REMATCH)) return null;
    // Whoever sent the link may sit in another tab, where the browser lets the page sleep. They get time to come back.
    await start(ctx, duel._id, [{ ...duel.players[0]!, seenAt: Date.now() + AWAY_MS }, player(p)]);
    return { duelId: duel._id, code: duel.code };
  },
});

/** The same two again. Whoever asks first opens the new match and the other one walks into it. */
export const again = mutation({
  args: { ...who, duelId: v.id("duels") },
  handler: async (ctx, { duelId, ...p }) => {
    const { duel } = await seated(ctx, duelId, p.me);
    if (duel.state !== "over" || duel.players.length !== 2) throw new ConvexError("Finish this match first.");
    const next = duel.next && (await ctx.db.get("duels", duel.next));
    if (next && next.state !== "over" && seatOf(next, p.me) >= 0) {
      if (next.state === "waiting") await ctx.db.patch("duels", next._id, { players: [player(p)] });
      return { duelId: next._id, code: next.code };
    }
    await check(ctx, p.me);
    if (next?.state === "waiting" && next.players[0]!.seenAt >= Date.now() - WAITING_MS) {
      await start(ctx, next._id, [...next.players, player(p)]);
      return { duelId: next._id, code: next.code };
    }
    if (next?.state === "waiting") await ctx.db.patch("duels", next._id, { state: "over" });
    const made = await wait(ctx, p, "again");
    await ctx.db.patch("duels", duelId, { next: made.duelId });
    return made;
  },
});

/** Nobody came. A practice bot takes the empty seat, under a name that says so. */
export const invite = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const { duel } = await seated(ctx, duelId, me);
    if (duel.state !== "waiting") return;
    const bot = { key: "bot", nickname: BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)]!, outfit: randomOutfit(), hp: FULL, kos: 0, seenAt: Date.now() };
    await start(ctx, duelId, [...duel.players, bot], true);
  },
});

/** Settle whichever came first, the bell or a lost connection, before accepting a new heartbeat. */
async function advance(ctx: MutationCtx, duel: Doc<"duels">, now: number, here?: number) {
  if (duel.state !== "live") return duel;
  const first = goneAt(duel.players), gone = first <= now && !(duel.bot && here !== undefined);
  const at = gone ? first : now;
  if (at >= duel.since && !fighting(duel, at) && !struggling(duel, at)) {
    await endRound(ctx, duel, ahead(duel.players.map((p) => p.hp)));
    duel = (await ctx.db.get("duels", duel._id))!;
  }
  if (!gone || duel.state === "final") return duel;
  const [a, b] = duel.players.map((p) => p.seenAt);
  const winner = a === b ? (duel.bot ? 1 : here) : a! > b! ? 0 : 1;
  if (winner === undefined) await ctx.db.patch("duels", duel._id, { state: "over", walkover: true });
  else await over(ctx, duel, winner, { walkover: true });
  return null;
}

/** One clock per match, even if both pages stop sending heartbeats. */
export const clock = internalMutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }): Promise<void> => {
    const current = await ctx.db.get("duels", duelId);
    if (!current || current.state === "over" || current.state === "waiting") return;
    const now = Date.now(), duel = await advance(ctx, current, now);
    if (!duel) return;
    if (duel.state === "final") {
      if (!lastCall(duel, now)) return over(ctx, duel, duel.winner!, {});
      await ctx.scheduler.runAt(duel.since + LAST_WORD_MS, internal.duels.clock, { duelId });
      return;
    }
    const left = ROUND_SECONDS * 1000 - elapsed(duel, now);
    const end = left <= 0 ? Math.max(now + 250, duel.struggle!.at + STRUGGLE.ms + STRUGGLE.late) :
      (standsStill(duel.halt, now) ? duel.halt.until : now) + left;
    await ctx.scheduler.runAt(Math.min(goneAt(duel.players), end), internal.duels.clock, { duelId });
  },
});

/** A sign of life every few seconds. It also ends whatever has run out of time: a round, the last word, a rival who left. Answers with the server's clock, so both players count down together. */
export const beat = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }): Promise<number> => {
    const { duel: current, seat } = await seated(ctx, duelId, me);
    const now = Date.now(), duel = await advance(ctx, current, now, seat);
    if (!duel || duel.state === "over") return now;
    if (duel.state === "final" && (!lastCall(duel, now) || duel.players[1 - seat]!.seenAt < now - GONE_MS)) {
      await over(ctx, duel, duel.winner!, {});
      return now;
    }
    const players = duel.players.map((p, i) => (i === seat || p.key === "bot" ? { ...p, seenAt: now } : p));
    await ctx.db.patch("duels", duelId, { players });
    return now;
  },
});

/** Leaving is losing. */
export const leave = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const { duel: current, seat } = await seated(ctx, duelId, me);
    const duel = await advance(ctx, current, Date.now());
    if (!duel) return;
    if (duel.state === "waiting") await ctx.db.patch("duels", duelId, { open: false, state: "over" });
    else if (duel.state === "final") await over(ctx, duel, duel.winner!, {});
    else if (duel.state !== "over") await over(ctx, duel, 1 - seat, { walkover: true });
  },
});

/** The scoreboard, live for both players. Player keys never leave the server. */
export const watch = query({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const duel = await ctx.db.get("duels", duelId);
    const seat = seatOf(duel, me);
    if (!duel || seat < 0) return null;
    const next = duel.next && (await ctx.db.get("duels", duel.next));
    return {
      rematch: next?.state === "waiting" && next.players[0]!.key === duel.players[1 - seat]?.key && next.players[0]!.seenAt >= Date.now() - WAITING_MS,
      seat, code: duel.code, state: duel.state, bot: duel.bot, round: duel.round, winner: duel.winner ?? null, lastWord: duel.lastWord ?? null, walkover: duel.walkover ?? false,
      since: duel.since, usedKeys: duel.usedKeys, players: duel.players.map(({ nickname, outfit, hp, kos, mana, hype, charge, ails, realm, boosts }) => ({ nickname, outfit, hp, kos, mana: mana ?? { left: MANA.start, at: duel.since }, hype: hype ?? CALM, strain: charge?.hurt ?? 0, ails: ails ?? [], realm: realm ?? null, boosts: boosts ?? [] })),
      struggle: duel.struggle ?? null, idle: duel.idle ?? 0, halt: duel.halt ? { by: duel.halt.by, from: duel.halt.from, until: duel.halt.until } : null,
    };
  },
});
