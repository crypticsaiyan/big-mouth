import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { isDecent, safeNickname } from "../shared/decency";
import { cleanShout, findRepeat, ideaKey } from "../shared/idea";
import { senseOf } from "../shared/sense";
import { postEvent } from "./lib/feed";
import { seatOf } from "./lib/match";
import { crowdMay, guest } from "./lib/network";
import { bossValidator } from "./lib/validators";
import { limits } from "./limits";

/** No vowels and no lookalikes: easy to read out loud, impossible to spell something rude. */
const LETTERS = "BCDFGHJKMNPQRTVWXZ";

async function roomByCode(ctx: Pick<MutationCtx, "db">, code: string) {
  return ctx.db
    .query("rooms")
    .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
    .unique();
}

/** Ideas that no longer count: those of the match, or of the solo show. */
async function spentIn(ctx: Pick<QueryCtx, "db">, room: Doc<"rooms">): Promise<string[]> {
  if (room.duelId) return (await ctx.db.get("duels", room.duelId))?.usedKeys ?? [];
  return room.runId ? ((await ctx.db.get("runs", room.runId))?.usedKeys ?? []) : [];
}

/** Opens the fighter's room, or returns the one they already have. */
export const open = mutation({
  args: { me: v.string(), nickname: v.string() },
  handler: async (ctx, { me, nickname }) => {
    await guest(ctx, me);
    const mine = await ctx.db
      .query("rooms")
      .withIndex("by_player", (q) => q.eq("playerKey", me))
      .order("desc")
      .first();
    // Opened in the middle of a fight: hook the running show up to the room, so the no-repeat list applies.
    const run = await ctx.db
      .query("runs")
      .withIndex("by_player", (q) => q.eq("playerKey", me))
      .order("desc")
      .first();
    const live = run?.state === "live" ? run : null;
    if (mine) {
      await ctx.db.patch("rooms", mine._id, {
        nickname: safeNickname(nickname),
        touchedAt: Date.now(),
        ...(live ? { runId: live._id } : {}),
      });
      if (live) await ctx.db.patch("runs", live._id, { roomId: mine._id });
      return mine.code;
    }
    let code = "";
    do code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
    while (await roomByCode(ctx, code));
    const roomId = await ctx.db.insert("rooms", {
      code,
      playerKey: me,
      nickname: safeNickname(nickname),
      phase: "title",
      bossId: "rustalot",
      bossHealth: 1,
      health: 1,
      touchedAt: Date.now(),
      ...(live ? { runId: live._id } : {}),
    });
    if (live) await ctx.db.patch("runs", live._id, { roomId });
    return code;
  },
});

/** Everything a phone in the crowd needs, as one live subscription. */
export const view = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
      .unique();
    if (!room) return null;
    const events = await ctx.db
      .query("events")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .order("desc")
      .take(24);
    const waiting = await ctx.db
      .query("shouts")
      .withIndex("by_room", (q) => q.eq("roomId", room._id).eq("caught", false))
      .order("desc")
      .take(12);
    const duel = room.duelId ? await ctx.db.get("duels", room.duelId) : null;
    const spent = room.duelId ? (duel?.usedKeys ?? []) : await spentIn(ctx, room);
    const rival = duel?.players.find((p) => p.key !== room.playerKey)?.nickname ?? null;
    return {
      rival,
      code: room.code,
      fighter: room.nickname,
      phase: room.phase,
      bossId: room.bossId,
      bossHealth: room.bossHealth,
      health: room.health,
      events: events.map((e) => ({ id: e._id, kind: e.kind, text: e.text, by: e.by, damage: e.damage ?? null })),
      waiting: waiting
        .filter((s) => !findRepeat(s.key, spent))
        .slice(0, 8)
        .map((s) => ({ id: s._id, text: s.text, by: s.nickname })),
    };
  },
});

/** Someone in the crowd yells a weapon. Spent ideas bounce, because the no-repeat rule binds the crowd too. */
export const shout = mutation({
  args: { code: v.string(), me: v.string(), nickname: v.string(), text: v.string() },
  handler: async (ctx, { code, me, nickname, text }): Promise<"thrown" | "spent" | "refused" | "slow down" | "gone"> => {
    const room = await roomByCode(ctx, code);
    if (!room) return "gone";
    if (
      me.length > 100 ||
      !(await crowdMay(ctx)) ||
      !(await limits.limit(ctx, "crowdShout", { key: me })).ok ||
      !(await limits.limit(ctx, "crowdRoom", { key: room._id })).ok
    )
      return "slow down";
    // "Throw a piano" is an attack and "piano" is not, so the fighter gets the whole phrase.
    const idea = cleanShout(text);
    const key = ideaKey(idea);
    if (key.length < 2 || !isDecent(idea) || senseOf(text) === "nonsense") return "refused";
    const spent = await spentIn(ctx, room);
    const waiting = await ctx.db
      .query("shouts")
      .withIndex("by_room", (q) => q.eq("roomId", room._id).eq("caught", false))
      .order("desc")
      .take(20);
    if (findRepeat(key, [...spent, ...waiting.map((s) => s.key)])) return "spent";
    await ctx.db.insert("shouts", {
      roomId: room._id,
      nickname: safeNickname(nickname),
      text: senseOf(idea) === "nonsense" ? text.trim().replace(/\s+/g, " ").slice(0, 44) : idea,
      key,
      caught: false,
    });
    return "thrown";
  },
});

/** What the fighter sees over their head: the latest few shouts that still count as new. */
export const incoming = query({
  args: { me: v.string() },
  handler: async (ctx, { me }) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_player", (q) => q.eq("playerKey", me))
      .order("desc")
      .first();
    if (!room) return null;
    const spent = await spentIn(ctx, room);
    const waiting = await ctx.db
      .query("shouts")
      .withIndex("by_room", (q) => q.eq("roomId", room._id).eq("caught", false))
      .order("desc")
      .take(12);
    const fresh = waiting.filter((s) => !findRepeat(s.key, spent));
    return { code: room.code, shouts: fresh.slice(0, 3).map((s) => ({ id: s._id, text: s.text, by: s.nickname })) };
  },
});

export const grab = mutation({
  args: { me: v.string(), shoutId: v.id("shouts") },
  handler: async (ctx, { me, shoutId }) => {
    const shoutRow = await ctx.db.get("shouts", shoutId);
    const room = shoutRow && (await ctx.db.get("rooms", shoutRow.roomId));
    if (room?.playerKey === me) await ctx.db.patch("shouts", shoutId, { caught: true });
  },
});

/** The fighter's game reports the score after each hit. Events only, never positions or frames. */
export const report = mutation({
  args: {
    me: v.string(),
    phase: v.string(),
    bossId: bossValidator,
    bossHealth: v.number(),
    health: v.number(),
    duelId: v.optional(v.id("duels")),
  },
  handler: async (ctx, { me, ...state }) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_player", (q) => q.eq("playerKey", me))
      .order("desc")
      .first();
    if (!room) return;
    // A room shows the match its fighter is in, and no other.
    const duel = state.duelId && (await ctx.db.get("duels", state.duelId));
    const share = (n: number, previous: number) =>
      Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : Number.isFinite(previous) ? previous : 1;
    await ctx.db.patch("rooms", room._id, {
      duelId: duel && seatOf(duel, me) >= 0 ? duel._id : undefined,
      phase: state.phase.slice(0, 12),
      bossId: state.bossId,
      bossHealth: share(state.bossHealth, room.bossHealth),
      health: share(state.health, room.health),
      touchedAt: Date.now(),
    });
    if (state.phase === "final" && room.phase !== "final")
      await postEvent(ctx, room._id, { kind: "boss", text: "FINAL WORD", by: room.nickname });
  },
});
