import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { BACK_MS, BOT_NAMES, FULL, GONE_MS, LAST_WORD_MS, WAITING_MS } from "../shared/duel";
import { CALM } from "../shared/hype";
import { MANA } from "../shared/mana";
import { randomOutfit } from "../shared/outfit";
import { alive, seen } from "./lib/alive";
import { knockout } from "./lib/knockout";
import { check, compact, goneAt, player, REMATCH, start, wait, who } from "./lib/lobby";
import { editPlayer, ENDLESS, lastCall, seated, seatOf } from "./lib/match";
import { over } from "./lib/verdict";
import { levelValidator } from "./lib/validators";
import { limits } from "./limits";

/** More patience with a host who is somewhere else when the friend arrives. */
const AWAY_MS = 8000;

/** Takes the longest waiting player as the rival, or waits to be found. One transaction, so nobody is ever matched twice. */
export const find = mutation({
  args: who,
  handler: async (ctx, p) => {
    const key = await check(ctx, p.me, true);
    // If the whole front of the queue is stale, try fresh arrivals without sweeping the table.
    const batch = 10;
    for (const order of ["asc", "desc"] as const) {
      const waiting = await ctx.db
        .query("duels")
        .withIndex("by_open", (q) => q.eq("open", true))
        .order(order)
        .take(batch);
      if (order === "desc") waiting.reverse();
      for (const duel of waiting) {
        const host = duel.players[0]!,
          [seenAt = 0] = await seen(ctx, duel);
        if (host.key === p.me || seenAt < Date.now() - WAITING_MS) {
          await ctx.db.patch("duels", duel._id, { open: false, state: "over" });
          continue;
        }
        const hostKey = duel.strangerNetworks?.[0];
        if (hostKey && !(await limits.check(ctx, "abandonedNetwork", { key: hostKey })).ok) continue;
        await start(ctx, duel._id, [{ ...host, seenAt }, player(p)], { networks: [hostKey ?? "", key ?? ""] });
        return { duelId: duel._id, code: duel.code };
      }
      if (waiting.length < batch) break;
    }
    return wait(ctx, p, "find", key);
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
    const duel = await ctx.db
      .query("duels")
      .withIndex("by_code", (q) => q.eq("code", code.trim().toUpperCase()))
      .first();
    // Coming back to the same seat does not cost another match.
    if (duel && seatOf(duel, p.me) >= 0) return duel.state === "over" ? null : { duelId: duel._id, code: duel.code };
    await check(ctx, p.me);
    if (duel?.state !== "waiting" || duel.rumble || duel.code.startsWith(REMATCH)) return null;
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
    if (duel.rumble || duel.state !== "over" || duel.players.length !== 2) throw new ConvexError("Finish this match first.");
    const next = duel.next && (await ctx.db.get("duels", duel.next));
    if (next && next.state !== "over" && seatOf(next, p.me) >= 0) {
      if (next.state === "waiting") await ctx.db.patch("duels", next._id, { players: [player(p)] });
      return { duelId: next._id, code: next.code };
    }
    await check(ctx, p.me);
    const [seenAt = 0] = next ? await seen(ctx, next) : [];
    if (next?.state === "waiting" && seenAt >= Date.now() - WAITING_MS) {
      await start(ctx, next._id, [{ ...next.players[0]!, seenAt }, player(p)]);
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
  args: { duelId: v.id("duels"), me: v.string(), training: v.optional(v.boolean()), level: v.optional(levelValidator) },
  handler: async (ctx, { duelId, me, training, level }) => {
    const { duel } = await seated(ctx, duelId, me);
    if (duel.rumble || duel.state !== "waiting") return;
    const bot = {
      key: "bot",
      level: level ?? "normal",
      nickname: training ? "Dummy" : BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)]!,
      outfit: randomOutfit(),
      hp: FULL,
      kos: 0,
      seenAt: Date.now(),
    };
    const players = [{ ...duel.players[0]!, seenAt: bot.seenAt }, bot].map((p) => (training ? { ...p, ...ENDLESS } : p));
    await start(ctx, duelId, players, { bot: true, training });
  },
});

/** Settle a lost connection before accepting a new heartbeat. */
async function advance(ctx: MutationCtx, duel: Doc<"duels">, now: number, here?: number, times?: number[]) {
  if (duel.state === "final") {
    const present = (times ?? await seen(ctx, duel))[duel.winner!]! >= now - GONE_MS;
    if (lastCall(duel, now) && present) return duel;
    if (!present && duel.rumble) duel.players[duel.winner!]!.gone = true;
    await over(ctx, duel, duel.winner!, {});
    return null;
  }
  if (duel.state !== "live") return duel;
  const at = times ?? await seen(ctx, duel);
  if (duel.rumble) {
    const missing = at.flatMap((t, i) => !duel.players[i]!.level && !duel.players[i]!.gone && t < now - GONE_MS ? [i] : []);
    return missing.length ? knockout(ctx, duel, missing.sort((a, b) => at[a]! - at[b]!), true) : duel;
  }
  if (goneAt(at) > now || (duel.bot && here !== undefined)) return duel;
  const [a, b] = at;
  const winner = a === b ? (duel.bot ? 1 : here) : a! > b! ? 0 : 1;
  if (winner === undefined) await ctx.db.patch("duels", duel._id, { state: "over", walkover: true });
  else await over(ctx, duel, winner, { walkover: true });
  return null;
}

/** Takes a rematch back once whoever asked for it is gone, so the offer disappears for the rival without anybody asking for the time. */
export const unanswered = internalMutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }): Promise<void> => {
    const duel = await ctx.db.get("duels", duelId);
    if (duel?.state !== "waiting" || duel.rumble) return;
    const until = (await seen(ctx, duel))[0]! + WAITING_MS + 1;
    if (until > Date.now()) await ctx.scheduler.runAt(until, internal.duels.unanswered, { duelId });
    else await ctx.db.patch("duels", duelId, { state: "over" });
  },
});

/** One clock per match, even if both pages stop sending heartbeats. */
export const clock = internalMutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }): Promise<void> => {
    const current = await ctx.db.get("duels", duelId);
    if (!current || current.state === "over" || current.state === "waiting") return;
    const now = Date.now(),
      times = await seen(ctx, current),
      duel = await advance(ctx, current, now, undefined, times);
    if (!duel) return;
    if (duel.state === "final") {
      const gone = goneAt([times[duel.winner!]!]);
      await ctx.scheduler.runAt(Math.min(gone, duel.since + LAST_WORD_MS), internal.duels.clock, { duelId });
      return;
    }
    const at = times.filter((_, i) => !duel.rumble || (!duel.players[i]!.level && !duel.players[i]!.gone));
    await ctx.scheduler.runAt(goneAt(at), internal.duels.clock, { duelId });
  },
});

/** A sign of life every few seconds. It also ends whatever has run out of time: the last word, a rival who left. Answers with the server's clock, so both players count down together. */
export const beat = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }): Promise<number> => {
    const { duel: current, seat } = await seated(ctx, duelId, me);
    const now = Date.now();
    if (current.players[seat]!.gone) return now;
    const duel = await advance(ctx, current, now, seat);
    if (!duel || duel.state === "over" || duel.players[seat]!.gone) return now;
    // Somebody with extra time to come back has just come back.
    if (duel.players[seat]!.seenAt > now) await editPlayer(ctx, duel, seat, { seenAt: now });
    await alive(ctx, duel, seat, now);
    return now;
  },
});

/** The page of this player just closed. Unless it was a reload and they are back in a moment, they have left. */
export const away = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }): Promise<void> => {
    const { duel, seat } = await seated(ctx, duelId, me);
    if (duel.players[seat]!.gone || (duel.state !== "live" && duel.state !== "final")) return;
    const now = Date.now(),
      at = now - GONE_MS + BACK_MS,
      last = (await seen(ctx, duel))[seat]!;
    // Never more time than they had.
    if (last <= at) return;
    if (duel.players[seat]!.seenAt > at) await editPlayer(ctx, duel, seat, { seenAt: at });
    await alive(ctx, duel, seat, at);
    await ctx.scheduler.runAt(now + BACK_MS + 1, internal.duels.deserted, { duelId });
  },
});

/** Nobody came back. The regular clock of the match would only look later. */
export const deserted = internalMutation({
  args: { duelId: v.id("duels") },
  handler: async (ctx, { duelId }): Promise<void> => {
    const duel = await ctx.db.get("duels", duelId);
    if (duel) await advance(ctx, duel, Date.now());
  },
});

/** Leaving is losing. */
export const leave = mutation({
  args: { duelId: v.id("duels"), me: v.string() },
  handler: async (ctx, { duelId, me }) => {
    const { duel: current, seat } = await seated(ctx, duelId, me);
    const duel = await advance(ctx, current, Date.now());
    if (!duel || duel.players[seat]!.gone) return;
    if (duel.rumble && duel.state === "waiting") return ctx.db.patch("duels", duelId, await compact(ctx, duel, me));
    if (duel.rumble && duel.state === "live") return void (await knockout(ctx, duel, [seat], true));
    if (duel.state === "waiting") await ctx.db.patch("duels", duelId, { open: false, state: "over" });
    else if (duel.state === "final") {
      if (duel.rumble) {
        duel.players[seat]!.gone = true;
        if (seat !== duel.winner) await ctx.db.patch("duels", duelId, { players: duel.players });
      }
      if (seat === duel.winner) await over(ctx, duel, seat, {});
    } else if (duel.state !== "over") await over(ctx, duel, 1 - seat, { walkover: true });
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
      rumble: duel.rumble ?? false,
      keeper: duel.keeper ?? 0,
      last: duel.last ?? null,
      fillAt: duel.fillAt ?? null,
      rematch: !duel.rumble && next?.state === "waiting" && next.players[0]!.key === duel.players[1 - seat]?.key,
      seat,
      code: duel.code,
      state: duel.state,
      bot: duel.bot,
      training: duel.training ?? false,
      round: duel.round,
      winner: duel.winner ?? null,
      lastWord: duel.lastWord ?? null,
      walkover: duel.walkover ?? false,
      disputed: duel.disputed ?? false,
      since: duel.since,
      usedKeys: duel.usedKeys,
      players: duel.players.map(({ nickname, outfit, hp, kos, level, place, by, gone, mana, hype, charge, ails, realm, boosts }) => ({
        nickname,
        outfit,
        hp,
        kos,
        level: level ?? null,
        place: place ?? null,
        by: by ?? null,
        gone: gone ?? false,
        mana: mana ?? { left: MANA.start, at: duel.since },
        hype: hype ?? CALM,
        strain: charge?.hurt ?? 0,
        ails: ails ?? [],
        realm: realm ?? null,
        boosts: boosts ?? [],
      })),
      struggle: duel.struggle ?? null,
      idle: duel.idle ?? 0,
      halt: duel.halt ? { by: duel.halt.by, from: duel.halt.from, until: duel.halt.until } : null,
    };
  },
});
