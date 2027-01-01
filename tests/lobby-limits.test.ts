import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { getFunctionName } from "convex/server";
import { afterEach, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { ANSWER_MS, GONE_MS, LAST_WORD_MS, QUIET_MS } from "../shared/duel";
import { FIRST_OUTFIT } from "../shared/outfit";
import { allowDirect, directAllowed, Peer } from "../src/net/peer";

const convex = vi.hoisted(() => ({ mutation: vi.fn(), watchQuery: vi.fn() }));
vi.mock("../src/net/backend", () => ({ me: "me", convex }));
const modules = import.meta.glob("../convex/**/*.ts");
const player = (i: number) => ({ me: "player-key-0123456789-" + i, nickname: "Priya", outfit: FIRST_OUTFIT });

function world() {
  vi.useFakeTimers();
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  return t;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

async function pair() {
  const t = world();
  const { duelId } = await t.mutation(api.duels.find, player(0));
  await t.mutation(api.duels.find, player(1));
  return { t, duelId, a: { duelId, me: player(0).me }, b: { duelId, me: player(1).me } };
}

it("keeps the last word when the loser leaves or falls silent", async () => {
  const { t, duelId, a, b } = await pair();
  vi.setSystemTime(Date.now() + GONE_MS + 1);
  await t.run(async (ctx) => {
    await ctx.db.patch("duels", duelId, { state: "final", since: Date.now(), winner: 0 });
    await ctx.db.insert("heartbeats", { duelId, seat: 0, at: Date.now() });
  });
  await t.mutation(api.duels.leave, b);
  await t.mutation(api.duels.beat, a);
  expect((await t.query(api.duels.watch, a))?.state).toBe("final");
  vi.setSystemTime(Date.now() + LAST_WORD_MS);
  await t.mutation(internal.duels.clock, { duelId });
  expect((await t.query(api.duels.watch, a))?.state).toBe("over");
});

it.each(["leave", "silence"])("ends the last word on winner %s", async (how) => {
  const { t, duelId, a, b } = await pair();
  if (how === "silence") vi.setSystemTime(Date.now() + GONE_MS + 1);
  await t.run((ctx) => ctx.db.patch("duels", duelId, { state: "final", since: Date.now(), winner: 1 }));
  if (how === "leave") await t.mutation(api.duels.leave, b);
  else await t.mutation(api.duels.beat, a);
  expect((await t.query(api.duels.watch, a))?.state).toBe("over");
});

it("counts early stranger walkovers across keys, leaves private games open and refills", async () => {
  const t = world();
  const school = t.withRequestMetadata({ ip: "192.0.2.1" });
  const friend = t.withRequestMetadata({ ip: "192.0.2.2" });
  // Neither a late departure nor leaving a private match spends the allowance.
  const late = await school.mutation(api.duels.find, player(301));
  await friend.mutation(api.duels.find, player(302));
  for (let i = 0; i < 2; i++) {
    vi.setSystemTime(Date.now() + 10_100);
    for (const n of [301, 302]) await t.mutation(api.duels.beat, { duelId: late.duelId, me: player(n).me });
  }
  await school.mutation(api.duels.leave, { duelId: late.duelId, me: player(301).me });
  const codeGame = await friend.mutation(api.duels.host, player(303));
  await school.mutation(api.duels.join, { ...player(304), code: codeGame.code });
  await school.mutation(api.duels.leave, { duelId: codeGame.duelId, me: player(304).me });
  for (let i = 0; i < 20; i++) {
    const host = player(i), guest = player(i + 100);
    const { duelId } = await friend.mutation(api.duels.find, host);
    await school.mutation(api.duels.find, guest);
    if (!i) {
      const score = await t.query(api.duels.watch, { duelId, me: host.me });
      expect(score).not.toHaveProperty("strangerNetworks");
      vi.setSystemTime(Date.now() + 100);
      await friend.mutation(api.duels.beat, { duelId, me: host.me });
      vi.setSystemTime(Date.now() + QUIET_MS);
      await friend.mutation(api.duels.missing, { duelId, me: host.me, seat: 1 });
      vi.setSystemTime(Date.now() + ANSWER_MS);
      await t.mutation(internal.duels.unheard, { duelId, seat: 1, since: Date.now() - ANSWER_MS });
    } else await school.mutation(api.duels.leave, { duelId, me: guest.me });
  }
  const waiting = await friend.mutation(api.duels.find, player(200));
  await expect(school.mutation(api.duels.find, player(201))).rejects.toThrow(/left early/);
  const privateGame = await school.mutation(api.duels.host, player(202));
  await school.mutation(api.duels.invite, { duelId: privateGame.duelId, me: player(202).me, training: true });
  vi.setSystemTime(Date.now() + 30_000);
  await friend.mutation(api.duels.beat, { duelId: waiting.duelId, me: player(200).me });
  expect(await school.mutation(api.duels.find, player(203))).toEqual(waiting);
});

it("keeps the newest letter of each seat and slows bursts", async () => {
  const { t, a, b } = await pair();
  for (let i = 0; i < 12; i++) await t.mutation(api.signals.send, { ...a, data: "offer " + i });
  expect(await t.query(api.signals.inbox, b)).toMatchObject([{ data: "offer 7" }]);
  await t.mutation(api.signals.send, { ...b, data: "answer" });
  vi.setSystemTime(Date.now() + 1000);
  await t.mutation(api.signals.send, { ...a, data: "offer again" });
  expect(await t.query(api.signals.inbox, b)).toMatchObject([{ data: "offer again" }]);
  expect(await t.query(api.signals.inbox, a)).toMatchObject([{ data: "answer" }]);
});

it("keeps up with relay play and limits a flood to one seat", async () => {
  const { t, a, b } = await pair();
  for (let i = 0; i < 30; i++) {
    vi.setSystemTime(Date.now() + 110);
    await t.mutation(api.moves.put, { ...a, data: String(i) });
    expect(await t.query(api.moves.latest, b)).toBe(String(i));
  }
  for (let i = 0; i < 30; i++) await t.mutation(api.moves.put, { ...a, data: "burst" + i });
  expect(await t.query(api.moves.latest, b)).not.toBe("burst29");
  await t.mutation(api.moves.put, { ...b, data: "other" });
  expect(await t.query(api.moves.latest, a)).toBe("other");
});
const SOCK = JSON.stringify({ ok: true, name: "Wet Sock", base: "sock", atk: "swing", el: "water", mat: "cloth", size: 2, wt: 1, n: 1, tags: ["cloth", "gross"], line: "Squelch.", parts: ["boot 0 0 0 1 1 1 0 0 0 ffffff", "drop 0 1 0 .3 .3 .3 0 0 0 5fd3ff"] });

it("waits for judgment of the short idea and keeps the first invention", async () => {
  const t = world();
  vi.stubEnv("ASSEMBLYAI_API_KEY", "test");
  const replies = [SOCK, '{"ok":false,"why":"nonsense"}', SOCK.replace("Wet Sock", "Different")];
  const fetch = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: replies.shift() } }] })));
  vi.stubGlobal("fetch", fetch);
  async function say(i: number, shout = "teapot") {
    const me = player(i).me;
    const runId = await t.mutation(api.runs.start, { me, nickname: i ? "Sam" : "Priya", boss: "rustalot" });
    return t.action(api.forge.say, { runId, me, shout, final: false });
  }
  const first = await say(0, "teapot very big red giant huge bomb");
  expect(first).toMatchObject({ status: "ready", worldFirst: true });
  expect(await say(1)).toMatchObject({ status: "nonsense" });
  expect(await say(2)).toMatchObject({ inventor: "Priya", worldFirst: false, recipe: first.status === "ready" && first.recipe });
  expect(await say(3)).toMatchObject({ inventor: "Priya", source: "armory" });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("relays both ways without creating a peer or reading letters when disabled", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  const rtc = vi.fn();
  vi.stubGlobal("RTCPeerConnection", rtc);
  vi.stubGlobal("performance", { now: () => 1000 });
  convex.watchQuery.mockReturnValue({ onUpdate: (fn: () => void) => { fn(); return vi.fn(); }, localQueryResult: () => "[[1]]" });
  convex.mutation.mockResolvedValue(null);
  expect(directAllowed()).toBe(true);
  allowDirect(false);
  for (const seat of [0, 1]) {
    const receive = vi.fn();
    const peer = new Peer("duel" as Id<"duels">, seat, receive);
    peer.send([2]);
    expect(receive).toHaveBeenCalledWith([1]);
    peer.close();
  }
  expect(rtc).not.toHaveBeenCalled();
  expect(convex.watchQuery.mock.calls.map(([fn]) => getFunctionName(fn))).toEqual(["moves:latest", "moves:latest"]);
  expect(convex.mutation.mock.calls.map(([fn]) => getFunctionName(fn))).toEqual(["moves:put", "moves:put"]);
});
