import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { safeNickname } from "../../shared/decency";
import { FULL, GONE_MS, READY_MS, REMATCH, WAITING_MS } from "../../shared/duel";
import { packOutfit, type Outfit } from "../../shared/outfit";
import { RUMBLE } from "../../shared/rumble";
import { limits } from "../limits";
import { latest } from "../hotWords";
import { seen } from "./alive";
import { guest } from "./network";
import { bump } from "./totals";
import { outfitValidator } from "./validators";

export const who = { me: v.string(), nickname: v.string(), outfit: outfitValidator };
const LETTERS = "BCDFGHJKMNPQRTVWXZ";

export const player = (p: { me: string; nickname: string; outfit: Outfit }) => ({
  key: p.me,
  nickname: safeNickname(p.nickname),
  look: packOutfit(p.outfit),
  hp: FULL,
  kos: 0,
  seenAt: Date.now(),
});

export async function wait(
  ctx: MutationCtx,
  p: { me: string; nickname: string; outfit: Outfit },
  kind: "find" | "host" | "again" | "rumble",
  network?: string,
): Promise<{ duelId: Id<"duels">; code: string }> {
  let code = "";
  const prefix = kind === "again" ? REMATCH : "";
  do code = prefix + Array.from({ length: 5 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
  while (
    await ctx.db
      .query("duels")
      .withIndex("by_code", (q) => q.eq("code", code))
      .first()
  );
  const fillAt = kind === "rumble" ? Date.now() + RUMBLE.waitMs : undefined;
  const duelId = await ctx.db.insert("duels", {
    code,
    ...(fillAt && { rumble: true, fillAt, keeper: 0 }),
    ...((network || fillAt) && { strangerNetworks: [network ?? ""] }),
    open: kind === "find",
    state: "waiting",
    bot: false,
    players: [player(p)],
    usedKeys: [],
    round: 1,
    since: Date.now(),
  });
  await ctx.db.insert("seats", { duelId, key: p.me, seat: 0, rumble: fillAt ? true : undefined });
  if (fillAt) await ctx.scheduler.runAt(fillAt, internal.rumble.fill, { duelId });
  if (kind === "again") await ctx.scheduler.runAfter(WAITING_MS + 1, internal.duels.unanswered, { duelId });
  return { duelId, code };
}

export async function check(ctx: MutationCtx, me: string, strangers = false) {
  const key = await guest(ctx, me);
  await limits.limit(ctx, "duelPlayer", { key: me, throws: true });
  if (strangers && key && !(await limits.check(ctx, "abandonedNetwork", { key })).ok) {
    throw new ConvexError("Too many matches left early on this connection. Try again in 30 seconds or play a friend or bot.");
  }
  return key;
}

export const goneAt = (seenAt: number[]) => Math.min(...seenAt) + GONE_MS + 1;

export async function start(
  ctx: MutationCtx,
  duelId: Id<"duels">,
  players: Doc<"duels">["players"],
  { bot = false, training, networks }: { bot?: boolean; training?: boolean; networks?: string[] } = {},
) {
  await ctx.db.patch("duels", duelId, {
    open: false, bot, state: "live", players, since: Date.now() + READY_MS,
    hot: (await latest(ctx)).map((h) => h.word),
    ...(bot && { keeper: 0 }),
    ...(training && { training }),
    ...(networks && { strangerNetworks: networks, pairedAt: Date.now() }),
  });
  if (!bot && players.length === 2) await ctx.db.insert("seats", { duelId, key: players[1]!.key, seat: 1 });
  if (!training) await bump(ctx, "games");
  await ctx.scheduler.runAt(goneAt(players.map((p) => p.seenAt)), internal.duels.clock, { duelId });
}

/** Keep signs of life with their owners as the waiting line closes up. The caller saves the new list. */
export async function compact(ctx: MutationCtx, duel: Doc<"duels">, leaving?: string) {
  const at = await seen(ctx, duel);
  const keep = duel.players.flatMap((p, i) => p.key !== leaving && at[i]! >= Date.now() - WAITING_MS ? [i] : []);
  if (keep.length !== duel.players.length) {
    const seats = await ctx.db.query("seats").withIndex("by_player", (q) => q.eq("duelId", duel._id)).take(RUMBLE.seats);
    for (const row of seats) {
      const seat = keep.indexOf(row.seat);
      if (seat < 0) await ctx.db.delete("seats", row._id);
      else if (seat !== row.seat) await ctx.db.patch("seats", row._id, { seat });
    }
    // The new players array remembers their last heartbeat. Nobody inherits the previous occupant's.
    const beats = await ctx.db.query("heartbeats").withIndex("by_duel", (q) => q.eq("duelId", duel._id)).take(RUMBLE.seats);
    for (const row of beats) await ctx.db.delete("heartbeats", row._id);
  }
  return {
    players: keep.map((i) => ({ ...duel.players[i]!, seenAt: at[i]! })),
    strangerNetworks: keep.map((i) => duel.strangerNetworks?.[i] ?? ""),
    ...(!keep.length && { state: "over" as const }),
  };
}
