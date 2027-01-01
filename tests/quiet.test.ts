import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { getFunctionName } from "convex/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { ANSWER_MS, BACK_MS, FULL, LAST_WORD_MS, PAGE, QUIET_MS, READY_MS } from "../shared/duel";
import { itemOf } from "../shared/items";
import { FIRST_OUTFIT } from "../shared/outfit";
import type { Recipe } from "../shared/recipe";
import { Peer } from "../src/net/peer";

const convex = vi.hoisted(() => ({ mutation: vi.fn(), watchQuery: vi.fn(), action: vi.fn() }));
vi.mock("../src/net/backend", () => ({ me: "me", convex }));

const ana = "player-key-ana-0123456789", bo = "player-key-bo-0123456789";
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function match() {
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  limiterTest.register(t);
  const as = (me: string) => ({ me, nickname: "Player", outfit: FIRST_OUTFIT });
  const { duelId } = await t.mutation(api.duels.find, as(ana));
  await t.mutation(api.duels.find, as(bo));
  const pass = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await t.finishInProgressScheduledFunctions();
  };
  await pass(READY_MS);
  const score = async () => (await t.query(api.duels.watch, { duelId }))!;
  const beat = (me: string) => t.mutation(api.duels.beat, { duelId, me });
  const miss = (me: string, seat: number) => t.mutation(api.duels.missing, { duelId, me, seat });
  const say = (me: string, shout: string) => t.mutation(api.duelWords.call, { duelId, me, shout, bot: false, spot: [0, 0] });
  const page = (page: number) => t.query(api.duelWords.page, { duelId, page });
  return { t, duelId, pass, score, beat, miss, say, page };
}

it("lets a rival who was called missing answer, and ends the match if nobody does", async () => {
  const r = await match();
  await r.beat(bo);
  await r.miss(ana, 1);
  expect((await r.score()).players[1]!.missed).toBe(false);
  await r.pass(QUIET_MS);
  await r.miss(ana, 1);
  expect((await r.score()).players[1]!.missed).toBe(true);
  await r.beat(bo);
  await r.pass(ANSWER_MS + 100);
  expect(await r.score()).toMatchObject({ state: "live" });
  expect((await r.score()).players[1]!.missed).toBe(false);
  await r.pass(QUIET_MS);
  await r.miss(ana, 1);
  await r.pass(ANSWER_MS + 100);
  expect(await r.score()).toMatchObject({ state: "over", winner: 0, walkover: true });
});

it("lets nobody call themselves or a stranger missing", async () => {
  const r = await match();
  await r.pass(QUIET_MS);
  await r.miss(ana, 0);
  await r.miss(ana, 5);
  await expect(r.miss("player-key-cy-0123456789", 1)).rejects.toThrow();
  expect((await r.score()).players.map((p) => p.missed)).toEqual([false, false]);
});

it("gives whoever reloads the whole time to come back, even if the rival has just asked for them", async () => {
  const r = await match();
  await r.beat(bo);
  await r.pass(QUIET_MS);
  await r.miss(ana, 1);
  await r.pass(ANSWER_MS - 1000);
  await r.t.mutation(api.duels.away, { duelId: r.duelId, me: bo });
  await r.pass(3000);
  expect((await r.score()).state).toBe("live");
  await r.beat(bo);
  await r.pass(5000);
  expect((await r.score()).state).toBe("live");
  await r.t.mutation(api.duels.away, { duelId: r.duelId, me: bo });
  await r.pass(BACK_MS + 100);
  expect(await r.score()).toMatchObject({ state: "over", winner: 0, walkover: true });
});

it("ends the time for the last word on the bell, although nobody sends a heartbeat", async () => {
  const r = await match();
  await r.t.run(async (ctx) => {
    const duel = (await ctx.db.get("duels", r.duelId))!;
    await ctx.db.patch("duels", r.duelId, { players: [{ ...duel.players[0]!, kos: 1 }, { ...duel.players[1]!, hp: 1 }] });
  });
  await r.t.mutation(api.duelItems.punch, { duelId: r.duelId, me: bo, step: 0, bot: false });
  expect((await r.score()).state).toBe("final");
  await r.pass(LAST_WORD_MS + 50);
  expect(await r.score()).toMatchObject({ state: "over", winner: 0, walkover: false });
});

it("says a known word in one transaction and files it on small pages for both", async () => {
  const r = await match();
  for (const [i, word] of ["fireball", "uppercut", "pistol"].entries()) {
    await r.pass(6000);
    expect(await r.say(i % 2 ? bo : ana, word)).toEqual({ status: "said" });
  }
  expect((await r.score()).said).toBe(3);
  expect(PAGE).toBe(2);
  expect((await r.page(0)).map((w) => w.key)).toEqual(["fireball", "uppercut"]);
  expect((await r.page(1)).map((w) => w.key)).toEqual(["pistol"]);
  expect(await r.page(2)).toEqual([]);
  // A match from before there were pages: whoever reloads finds its words on the first one.
  await r.t.run(async (ctx) => {
    for (const c of await ctx.db.query("casts").collect()) await ctx.db.patch("casts", c._id, { page: undefined });
  });
  expect((await r.page(0)).map((w) => w.key)).toEqual(["fireball", "uppercut", "pistol"]);
});

it("tells through the word itself what became of an idea that the AI had to look at", async () => {
  const r = await match();
  const said = await r.say(ana, "throw a rusty teapot");
  expect(said).toMatchObject({ status: "forging" });
  await r.pass(100);
  expect(await r.page(0)).toMatchObject([{ id: (said as { castId: string }).castId, state: "ready", source: "word", answer: null }]);
  await r.pass(6000);
  await r.say(ana, "quarterly tax banana meeting");
  await r.pass(100);
  expect((await r.page(0))[1]).toMatchObject({ state: "refused", answer: { status: "nonsense" } });
});

it("does not call off an honest fight with one weapon after the other", async () => {
  const r = await match(), used: Id<"casts">[] = [];
  for (const [i, word] of ["katana", "axe", "sword", "pistol"].entries()) {
    const me = i % 2 ? bo : ana, victim = i % 2 ? ana : bo;
    await r.pass(9000);
    await r.beat(ana);
    await r.beat(bo);
    expect(await r.say(me, word)).toEqual({ status: "said" });
    const cast = (await r.page(Math.floor(i / PAGE)))[i % PAGE]!, id = cast.id;
    const item = itemOf(cast.recipe as Recipe, cast.worth!.amount)!;
    expect(await r.t.mutation(api.duelItems.take, { duelId: r.duelId, me, castId: id, bot: false })).toBe(true);
    await r.t.run(async (ctx) => {
      const duel = (await ctx.db.get("duels", r.duelId))!;
      await ctx.db.patch("duels", r.duelId, { players: duel.players.map((p) => ({ ...p, hp: FULL })) });
    });
    await r.pass(item.pace * 4000 + 1000);
    await r.t.mutation(api.duelItems.hit, { duelId: r.duelId, me: victim, castId: id, hits: 3, upto: 3, spot: [0, 0] });
    await r.t.mutation(api.witness.saw, { duelId: r.duelId, me, casts: [{ cast: id, seen: 3 }], fists: 0 });
    used.push(id);
  }
  await r.beat(ana);
  await r.beat(bo);
  await r.pass(5000);
  expect(await r.score()).toMatchObject({ state: "live", disputed: false });
  expect(used).toHaveLength(4);
});

/** Two browsers whose letters go through a table, like convex/signals.ts. */
function letters() {
  const box = new Map<number, { id: string; data: string }>(), readers = new Map<number, () => void>();
  const relays = new Set<() => void>();
  let count = 0;
  const wires: { seat: number; readyState: string; onopen(): void; onclose(): void; onmessage(e: { data: string }): void; send(d: string): void; close(): void }[] = [];
  class Line {
    iceGatheringState = "complete";
    localDescription: object | null = null;
    wire: (typeof wires)[number] | null = null;
    createDataChannel() {
      const wire = { seat: -1, readyState: "open", onopen() {}, onclose() {}, onmessage() {}, send() {}, close() { this.readyState = "closed"; } };
      wires.push((this.wire = wire));
      return wire;
    }
    async createOffer() { this.wire!.seat = 0; return { type: "offer", sdp: "o" }; }
    async createAnswer() { this.wire!.seat = 1; return { type: "answer", sdp: "a" }; }
    async setLocalDescription(d: object) { this.localDescription = d; }
    async setRemoteDescription() {}
    close() {}
  }
  vi.stubGlobal("RTCPeerConnection", Line);
  const join = (seat: number, many = false) => {
    convex.watchQuery.mockImplementation((ref) => {
      if (getFunctionName(ref) !== "signals:inbox") return { onUpdate: (call: () => void) => (relays.add(call), () => relays.delete(call)), localQueryResult: () => "[[1]]" };
      return { onUpdate: (call: () => void) => (readers.set(seat, call), queueMicrotask(call), () => {}), localQueryResult: () => (box.has(1 - seat) ? [box.get(1 - seat)!] : []) };
    });
    const peer = new Peer("duel" as Id<"duels">, seat, () => {}, 1 - seat, many);
    return peer;
  };
  convex.action.mockResolvedValue([]);
  convex.mutation.mockImplementation(async (ref, { data }) => {
    if (getFunctionName(ref) !== "signals:send") return null;
    const { kind } = JSON.parse(data) as { kind: string }, from = kind === "offer" ? 0 : 1;
    box.set(from, { id: String(++count), data });
    readers.get(1 - from)?.();
    return null;
  });
  const of = (seat: number) => wires.filter((w) => w.seat === seat);
  return { box, wires, join, of, relays };
}

it("calls again when the line breaks, and when the other browser has loaded its page anew", async () => {
  const r = letters(), a = r.join(0), b = r.join(1);
  await vi.advanceTimersByTimeAsync(10);
  expect(r.of(1)).toHaveLength(1);
  r.of(0)[0]!.onopen();
  r.of(1)[0]!.onopen();
  expect([a.direct, b.direct]).toEqual([true, true]);
  // The wire breaks. The first side calls again after a breath, with a new line on both sides.
  r.of(0)[0]!.onclose();
  expect(a.direct).toBe(false);
  await vi.advanceTimersByTimeAsync(1100);
  expect([r.of(0).length, r.of(1).length]).toEqual([2, 2]);
  r.of(0)[1]!.onopen();
  r.of(1)[1]!.onopen();
  expect([a.direct, b.direct]).toEqual([true, true]);
  // Bo reloads and answers the old letter. That tells Ana to make a new call.
  b.close();
  const again = r.join(1);
  await vi.advanceTimersByTimeAsync(10);
  expect(r.of(0)).toHaveLength(3);
  r.of(0)[2]!.onopen();
  r.of(1).at(-1)!.onopen();
  expect([a.direct, again.direct]).toEqual([true, true]);
  a.close();
  again.close();
});

it("gives up calling after a while", async () => {
  const r = letters(), a = r.join(0);
  await vi.advanceTimersByTimeAsync(300_000);
  expect(r.of(0)).toHaveLength(5);
  expect(a.direct).toBe(false);
  a.close();
});

it("notices a dead line although news still comes the long way", async () => {
  const r = letters(), a = r.join(0), b = r.join(1);
  await vi.advanceTimersByTimeAsync(10);
  r.of(0)[0]!.onopen();
  expect(a.pass("1")).toBe(true);
  for (let i = 0; i < 30; i++) {
    await vi.advanceTimersByTimeAsync(100);
    for (const call of r.relays) call();
  }
  expect(a.pass("1")).toBe(false);
  expect(a.direct).toBe(false);
  a.close();
  b.close();
});

it("listens to the long way again while a new line is being made in a rumble", async () => {
  const r = letters(), a = r.join(0, true), b = r.join(1, true);
  await vi.advanceTimersByTimeAsync(10);
  expect(r.relays.size).toBe(2);
  r.of(1)[0]!.onopen();
  expect(r.relays.size).toBe(1);
  r.of(0)[0]!.onopen();
  expect(r.relays.size).toBe(0);
  // Only the first side has noticed that it broke, and calls again.
  r.of(0)[0]!.onclose();
  await vi.advanceTimersByTimeAsync(1100);
  expect(r.of(1)).toHaveLength(2);
  expect(r.relays.size).toBe(2);
  a.close();
  b.close();
});
