import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { READY_MS } from "../shared/duel";
import { FIRST_OUTFIT } from "../shared/outfit";
import { networkOf, PER_NETWORK, REAL_MATCH, sameRequest, VOTES_A_DAY } from "../shared/requests";

const modules = import.meta.glob("../convex/**/*.ts");
const player = (n: number) => `player-key-number-${String(n).padStart(6, "0")}`;
const home = (n: number) => `203.0.113.${n}`;

function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  return t;
}
type World = ReturnType<typeof world>;
const enroll = (t: World, ...ns: number[]) => t.run(async (ctx) => {
  for (const n of ns) await ctx.db.insert("regulars", { playerKey: player(n) });
});
const from = (t: World, ip: string | null) => t.withRequestMetadata(ip === null ? {} : { ip });
const ask = (t: World, n: number, text: string, ip: string | null = home(n)) => from(t, ip).mutation(api.requests.ask, { me: player(n), text });
const board = (t: World, n: number) => t.query(api.requests.board, { me: player(n) });

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

describe("the right to vote", () => {
  /** Ana and Bo fight. Ana says `words` things, Bo nothing, and somebody goes down for good after `ms`. */
  async function fight(t: World, words: number, ms: number, leave = false) {
    const as = (n: number) => ({ me: player(n), nickname: "Ana", outfit: FIRST_OUTFIT });
    const { duelId } = await t.mutation(api.duels.find, as(1));
    await t.mutation(api.duels.find, as(2));
    vi.setSystemTime(Date.now() + READY_MS + 10);
    for (const shout of ["frozen trout", "uppercut", "laser", "tornado", "fireball"].slice(0, words)) {
      await t.run(async (ctx) => {
        const duel = (await ctx.db.get("duels", duelId))!;
        await ctx.db.patch("duels", duelId, { players: duel.players.map((p) => ({ ...p, mana: { left: 100, at: Date.now() } })) });
      });
      expect(await t.action(api.duelWords.say, { duelId, me: player(1), shout, bot: false })).toEqual({ status: "said" });
    }
    vi.setSystemTime(Date.now() + ms);
    if (!leave) await t.run((ctx) => ctx.db.patch("duels", duelId, { state: "final", winner: 0, since: Date.now() - 60_000 }));
    await t.run(async (ctx) => {
      const duel = (await ctx.db.get("duels", duelId))!;
      await ctx.db.patch("duels", duelId, { players: duel.players.map((p) => ({ ...p, seenAt: Date.now() })) });
    });
    await t.mutation(api.duels.leave, { duelId, me: player(2) });
  }

  it("comes with a finished match, for those who took part in it", async () => {
    const t = world();
    expect(await ask(t, 1, "yodel attack")).toEqual({ status: "play first" });
    await fight(t, REAL_MATCH.words, REAL_MATCH.ms);
    expect((await board(t, 1)).played).toBe(true);
    expect((await board(t, 2)).played).toBe(false);
  });

  it("does not come with a match that was over at once, had no words, or was abandoned", async () => {
    for (const [words, ms, leave] of [[REAL_MATCH.words, 1000, false], [REAL_MATCH.words - 1, REAL_MATCH.ms, false], [REAL_MATCH.words, REAL_MATCH.ms, true]] as const) {
      const t = world();
      await fight(t, words, ms, leave);
      expect((await board(t, 1)).played).toBe(false);
    }
  });
});

describe("votes for a move", () => {
  it("add up, once for each player, however the wish is put", async () => {
    const t = world();
    await enroll(t, 1, 2, 3);
    expect(await ask(t, 1, "a flying kick please")).toMatchObject({ status: "known" });
    expect(await ask(t, 1, "yodel attack")).toMatchObject({ status: "counted" });
    expect(await ask(t, 1, "a yodel attack!")).toMatchObject({ status: "already" });
    expect(await ask(t, 2, "attack yodel")).toMatchObject({ status: "counted" });
    const [first] = (await board(t, 3)).wanted;
    expect(first).toMatchObject({ votes: 2, mine: false });
    expect(await from(t, home(3)).mutation(api.requests.vote, { me: player(3), requestId: first!.id })).toMatchObject({ status: "counted" });
    expect(await from(t, home(4)).mutation(api.requests.vote, { me: player(4), requestId: first!.id })).toEqual({ status: "play first" });
    expect((await board(t, 3)).wanted).toMatchObject([{ votes: 3, mine: true }]);
  });

  it("count only a few times for one connection, whatever the keys say", async () => {
    const t = world();
    const many = Array.from({ length: PER_NETWORK + 2 }, (_, i) => i + 1);
    await enroll(t, ...many, 50);
    const answers = [];
    for (const n of many) answers.push((await ask(t, n, "yodel attack", home(9))).status);
    expect(answers).toEqual([...Array(PER_NETWORK).fill("counted"), "crowded", "crowded"]);
    expect(await ask(t, 50, "yodel attack", home(10))).toMatchObject({ status: "counted" });
    expect(await t.query(internal.requests.tally, {})).toMatchObject([{ votes: PER_NETWORK + 1, networks: 2 }]);
  });

  it("share one allowance when the address is unknown", async () => {
    const t = world();
    await enroll(t, 1, 2, 3, 4);
    for (const n of [1, 2, 3]) await ask(t, n, "yodel attack", null);
    expect(await ask(t, 4, "yodel attack", null)).toMatchObject({ status: "crowded" });
  });

  it("run out for the day", async () => {
    const t = world();
    await enroll(t, 1);
    const wishes = ["yodel attack", "accordion attack", "spaghetti attack", "origami attack"];
    const answers = [];
    for (const w of wishes) answers.push((await ask(t, 1, w)).status);
    expect(answers).toEqual([...Array(VOTES_A_DAY).fill("counted"), "enough"]);
    expect((await board(t, 1)).wanted).toHaveLength(VOTES_A_DAY);
  });

  it("are not for rude words, nonsense or moves that exist", async () => {
    const t = world();
    await enroll(t, 1);
    expect(await ask(t, 1, "fuck")).toEqual({ status: "refused" });
    expect(await ask(t, 1, "uppercut")).toEqual({ status: "known", name: "Uppercut" });
    expect((await board(t, 1)).wanted).toEqual([]);
  });

  it("never show a key, an address or the salt", async () => {
    const t = world();
    await enroll(t, 1);
    await ask(t, 1, "yodel attack");
    const seen = JSON.stringify([await board(t, 1), await t.query(internal.requests.tally, {})]);
    expect(seen).not.toMatch(/player-key|203\.0|salt/);
    const stored = JSON.stringify(await t.run((ctx) => ctx.db.query("ballots").collect()));
    expect(stored).not.toContain("203.0");
  });
});

it("knows a connection by its address", () => {
  expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
  // One home, two addresses out of its block.
  expect(networkOf("2001:db8:1:ab01::1")).toBe(networkOf("2001:0db8:0001:abff:1:2:3:4"));
  expect(networkOf("2001:db8:1:ab01::1")).not.toBe(networkOf("2001:db8:1:cd01::1"));
  expect(networkOf("2001:db8::1")).toBe("2001:0db8:0000:00");
});

it("tells a new twist from the same request", () => {
  expect(sameRequest("ice yodel", "yodel ice")).toBe(true);
  expect(sameRequest("yodel", "ice yodel")).toBe(false);
});
