import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { duelHit, EDGE, FULL, GONE_MS, LAST_WORD_MS, READY_MS, REPEAT_STING, RIPOSTE } from "../shared/duel";
import { FROM_ABOVE, itemOf } from "../shared/items";
import { moveRecipe } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";
import { STARTER } from "../shared/armoryStarter";
import type { Recipe } from "../shared/recipe";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789", BO = "player-key-bo-01234567890", CY = "player-key-cy-01234567890";
const as = (me: string, nickname: string) => ({ me, nickname, outfit: FIRST_OUTFIT });

function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  return t;
}
type World = ReturnType<typeof world>;
const watch = async (t: World, duelId: Id<"duels">, me = ANA) => (await t.query(api.duels.watch, { duelId, me }))!;
const say = (t: World, duelId: Id<"duels">, me: string, shout: string, bot = false) => t.action(api.duelWords.say, { duelId, me, shout, bot });

/** Ana and Bo, first round running. */
async function match(t: World) {
  const { duelId } = await t.mutation(api.duels.find, as(ANA, "Ana"));
  expect((await t.mutation(api.duels.find, as(BO, "Bo"))).duelId).toBe(duelId);
  vi.setSystemTime(Date.now() + READY_MS + 10);
  return duelId;
}
/** The victim's browser says that the newest word hit completely. */
async function hit(t: World, duelId: Id<"duels">, victim: string, share = 1) {
  const cast = (await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!;
  await t.mutation(api.duelBlows.land, { duelId, me: victim, castId: cast.id, share });
  return cast;
}

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("finding a rival", () => {
  it("pairs two strangers and starts the match", async () => {
    const t = world();
    const duelId = await match(t);
    expect(await watch(t, duelId)).toMatchObject({ seat: 0, state: "live", round: 1, players: [{ nickname: "Ana", hp: FULL }, { nickname: "Bo", hp: FULL }] });
    expect(await watch(t, duelId, BO)).toMatchObject({ seat: 1 });
    // The third one waits, and nobody outside can look in.
    expect((await t.mutation(api.duels.find, as(CY, "Cy"))).duelId).not.toBe(duelId);
    expect(await t.query(api.duels.watch, { duelId, me: CY })).toBeNull();
  });

  it("does not match anyone with a player who has left", async () => {
    const t = world();
    const old = await t.mutation(api.duels.find, as(ANA, "Ana"));
    vi.setSystemTime(Date.now() + 60_000);
    expect((await t.mutation(api.duels.find, as(BO, "Bo"))).duelId).not.toBe(old.duelId);
  });

  it("keeps private matches private and lets a friend in by code", async () => {
    const t = world();
    const { duelId, code } = await t.mutation(api.duels.host, as(ANA, "Ana"));
    expect((await t.mutation(api.duels.find, as(CY, "Cy"))).duelId).not.toBe(duelId);
    expect(await t.mutation(api.duels.join, { ...as(BO, "Bo"), code: code.toLowerCase() })).toMatchObject({ duelId });
    expect(await t.mutation(api.duels.join, { ...as(CY, "Cy"), code })).toBeNull();
  });

  it("never shows a player key", async () => {
    const t = world();
    expect(JSON.stringify(await watch(t, await match(t)))).not.toContain("player-key");
  });
});

describe("words in a match", () => {
  it("belong to whoever says them first, and a repeat stings", async () => {
    const t = world();
    const duelId = await match(t);
    expect(await say(t, duelId, ANA, "frozen trout")).toEqual({ status: "said" });
    // A moment later is bad luck, much later is not listening.
    expect(await say(t, duelId, BO, "a big frozen trout")).toMatchObject({ status: "repeat", mine: false });
    expect((await watch(t, duelId)).players[1]!.hp).toBe(FULL);
    vi.setSystemTime(Date.now() + 5000);
    expect(await say(t, duelId, BO, "frozen trout")).toMatchObject({ status: "repeat", mine: false });
    expect((await watch(t, duelId)).players[1]!.hp).toBe(FULL - REPEAT_STING);
  });

  it("only hurt when the browser of the victim says so, and never more than they are worth", async () => {
    const t = world();
    const duelId = await match(t);
    vi.setSystemTime(Date.now() + 5000);
    await say(t, duelId, ANA, "fireball");
    const { worth } = await hit(t, duelId, ANA);
    expect((await watch(t, duelId)).players[1]!.hp).toBe(FULL);
    await hit(t, duelId, BO, 0.5);
    await hit(t, duelId, BO, 40);
    await hit(t, duelId, BO);
    expect((await watch(t, duelId)).players[1]!.hp).toBe(FULL - worth!.amount);
  });
});

describe("boosts and skill", () => {
  const hp = async (t: World, duelId: Id<"duels">) => (await watch(t, duelId)).players.map((p) => p.hp);
  const outplay = async (t: World, duelId: Id<"duels">, me: string, how: "dodge" | "parry") =>
    t.mutation(api.duelBlows.outplay, { duelId, me, castId: (await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!.id, how });

  it("armor halves what the server takes away, until it runs out", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, BO, "iron armor");
    // Only the browser of whoever said it can put it on.
    await hit(t, duelId, ANA);
    await hit(t, duelId, BO);
    await say(t, duelId, ANA, "meteor");
    const soft = (await hit(t, duelId, BO)).worth!.amount;
    expect((await hp(t, duelId))[1]).toBe(FULL + Math.round(soft * -0.5));
    vi.setSystemTime(Date.now() + 11_000);
    const before = (await hp(t, duelId))[1]!;
    await say(t, duelId, ANA, "throw a piano");
    const { worth } = await hit(t, duelId, BO);
    expect((await hp(t, duelId))[1]).toBe(before - worth!.amount);
  });

  it("health comes back once, and thorns and vampire teeth move it around", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, ANA, "cactus suit");
    await hit(t, duelId, ANA);
    await say(t, duelId, BO, "uppercut");
    await hit(t, duelId, ANA);
    const [ana, bo] = await hp(t, duelId);
    expect(ana).toBeLessThan(FULL);
    expect(bo).toBe(FULL - Math.round((FULL - ana!) * 0.4));
    await say(t, duelId, ANA, "health potion");
    await hit(t, duelId, ANA);
    await hit(t, duelId, ANA);
    expect((await hp(t, duelId))[0]).toBe(Math.min(FULL, ana! + 28));
    await say(t, duelId, BO, "vampire");
    await hit(t, duelId, BO);
    await say(t, duelId, BO, "roundhouse kick");
    await hit(t, duelId, ANA);
    expect((await hp(t, duelId))[1]).toBeGreaterThan(bo! - 12);
  });

  it("counts no more parries than a hand can do, however many a page claims", async () => {
    const t = world();
    const duelId = await match(t);
    const recipe = moveRecipe("uppercut")!, worth = { ...duelHit(recipe, []), amount: 1 };
    for (let i = 0; i < 12; i++) {
      const castId = await t.run((ctx) => ctx.db.insert("casts", { duelId, seat: 0, round: 1, key: `jab ${i}`, shout: "jab", state: "ready", final: false, landed: 0, recipe, worth }));
      await t.mutation(api.duelBlows.outplay, { duelId, me: BO, castId, how: "parry" });
    }
    const parried = await t.run(async (ctx) => (await ctx.db.query("casts").collect()).filter((c) => c.outcome === "parry").length);
    expect(parried).toBe(5);
  });

  it("a parry sends part of it back, once, and a perfect dodge sharpens the next word", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, ANA, "uppercut");
    vi.setSystemTime(Date.now() + 1000);
    await outplay(t, duelId, ANA, "parry");
    expect(await hp(t, duelId)).toEqual([FULL, FULL]);
    await outplay(t, duelId, BO, "parry");
    await outplay(t, duelId, BO, "parry");
    const { worth } = (await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!;
    expect(await hp(t, duelId)).toEqual([FULL - Math.round(worth!.amount * RIPOSTE), FULL]);
    await say(t, duelId, ANA, "fireball");
    vi.setSystemTime(Date.now() + 1000);
    await outplay(t, duelId, BO, "dodge");
    const plain = duelHit(moveRecipe("roundhouse kick")!, []).amount;
    await say(t, duelId, BO, "roundhouse kick");
    expect((await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!.worth!.amount).toBe(Math.round(plain * EDGE));
  });
});

describe("things in the hand", () => {
  const newest = async (t: World, duelId: Id<"duels">) => (await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!;
  const hp = async (t: World, duelId: Id<"duels">) => (await watch(t, duelId)).players.map((p) => p.hp);

  it("belong to whoever grabs them first, and hurt swing by swing", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, ANA, "katana");
    const { id: castId, worth, recipe } = await newest(t, duelId), { each, uses } = itemOf(recipe as Recipe, worth!.amount)!;
    // It does nothing by itself, and nothing while it lies there.
    await hit(t, duelId, BO);
    await t.mutation(api.duelItems.hit, { duelId, me: BO, castId, hits: 1, upto: 1 });
    expect(await hp(t, duelId)).toEqual([FULL, FULL]);
    // Ana has the first moment for herself. After that Bo is faster and uses it against the one who said it.
    expect(await t.mutation(api.duelItems.take, { duelId, me: BO, castId, bot: false })).toBe(false);
    vi.setSystemTime(Date.now() + 1600);
    expect(await t.mutation(api.duelItems.take, { duelId, me: BO, castId, bot: false })).toBe(true);
    expect(await t.mutation(api.duelItems.take, { duelId, me: ANA, castId, bot: false })).toBe(false);
    await t.mutation(api.duelItems.hit, { duelId, me: BO, castId, hits: 1, upto: 1 });
    expect(await hp(t, duelId)).toEqual([FULL, FULL]);
    await t.mutation(api.duelItems.hit, { duelId, me: ANA, castId, hits: 5, upto: 2 });
    await t.mutation(api.duelItems.hit, { duelId, me: ANA, castId, hits: 2, upto: 2 });
    expect(await hp(t, duelId)).toEqual([FULL + Math.round(-each * 2), FULL]);
    vi.setSystemTime(Date.now() + 5000);
    await t.mutation(api.duelItems.hit, { duelId, me: ANA, castId, hits: 99, upto: 999 });
    await t.mutation(api.duelItems.hit, { duelId, me: ANA, castId, hits: 99, upto: 9999 });
    expect(await hp(t, duelId)).toEqual([FULL + Math.round(-each * uses), FULL]);
  });

  it("fly out of the hand when a swing is parried", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, ANA, "sword");
    const { id: castId } = await newest(t, duelId);
    await t.mutation(api.duelItems.take, { duelId, me: ANA, castId, bot: false });
    const parry = (me: string) => t.mutation(api.duelItems.outplay, { duelId, me, castId, how: "parry", upto: 2, spot: [3, 4] });
    await parry(ANA);
    expect((await newest(t, duelId)).holder).toBe(0);
    await parry(BO);
    expect(await newest(t, duelId)).toMatchObject({ holder: null, used: 2, spot: [3, 4] });
    expect(await t.mutation(api.duelItems.take, { duelId, me: BO, castId, bot: false })).toBe(true);
  });

  it("wings belong to whoever said them, and strike from above", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, ANA, "dragon wings");
    const { id: castId } = await hit(t, duelId, ANA);
    expect(await t.mutation(api.duelItems.take, { duelId, me: BO, castId, bot: false })).toBe(false);
    await t.mutation(api.duelItems.hit, { duelId, me: BO, castId, hits: 1, upto: 1 });
    expect(await hp(t, duelId)).toEqual([FULL, FULL - 10]);
    await say(t, duelId, ANA, "sniper rifle");
    const gun = await newest(t, duelId), { each } = itemOf(gun.recipe as Recipe, gun.worth!.amount)!;
    await t.mutation(api.duelItems.take, { duelId, me: ANA, castId: gun.id, bot: false });
    await t.mutation(api.duelItems.hit, { duelId, me: BO, castId: gun.id, hits: 1, upto: 1 });
    expect((await hp(t, duelId))[1]).toBe(FULL - 10 + Math.round(-each * FROM_ABOVE));
  });
});

describe("rounds", () => {
  it("run to two knockouts, and a last word", async () => {
    const t = world();
    const duelId = await match(t);
    const words = ["uppercut", "throw a piano", "fireball", "bees", "anvil", "tornado", "cactus punch", "laser beam", "earthquake", "grenade", "shark", "headbutt", "lightning", "meteor", "poison gas", "roundhouse kick"];
    while ((await watch(t, duelId)).state === "live") {
      await say(t, duelId, ANA, words.shift()!);
      await hit(t, duelId, BO);
      vi.setSystemTime(Date.now() + 8000);
    }
    expect(await watch(t, duelId)).toMatchObject({ state: "final", winner: 0, players: [{ kos: 2 }, { kos: 0 }] });
    expect(await say(t, duelId, BO, "umbrella")).toEqual({ status: "closed" });
    await say(t, duelId, ANA, words.shift()!);
    const end = await watch(t, duelId);
    expect(end).toMatchObject({ state: "over", winner: 0 });
    expect(end.lastWord).toBeTruthy();
  });

  it("go on without a time limit until somebody is knocked out", async () => {
    const t = world();
    const duelId = await match(t);
    await say(t, duelId, BO, "uppercut");
    await hit(t, duelId, ANA);
    const { players } = await watch(t, duelId);
    for (let s = 0; s <= 600; s += 5) {
      await t.mutation(api.duels.beat, { duelId, me: ANA });
      await t.mutation(api.duels.beat, { duelId, me: BO });
      vi.setSystemTime(Date.now() + 5000);
    }
    expect(await watch(t, duelId)).toMatchObject({ state: "live", round: 1, players: players.map(({ hp }) => ({ kos: 0, hp })) });
  });

  it("end when a player leaves", async () => {
    const t = world();
    const duelId = await match(t);
    vi.setSystemTime(Date.now() + GONE_MS + 100);
    await t.mutation(api.duels.beat, { duelId, me: BO });
    expect(await watch(t, duelId)).toMatchObject({ state: "over", winner: 1, walkover: true });
  });
});

describe("the practice bot", () => {
  it("takes the empty seat, says who it is, and is played by the only browser there", async () => {
    const t = world();
    const { duelId } = await t.mutation(api.duels.find, as(ANA, "Ana"));
    await t.mutation(api.duels.invite, { duelId, me: ANA });
    vi.setSystemTime(Date.now() + READY_MS + 10);
    expect((await watch(t, duelId)).players[1]!.nickname).toMatch(/^Bot /);
    await say(t, duelId, ANA, "throw a piano", true);
    await hit(t, duelId, ANA);
    expect((await watch(t, duelId)).players[0]!.hp).toBeLessThan(FULL);
    vi.setSystemTime(Date.now() + LAST_WORD_MS * 3);
    await t.mutation(api.duels.beat, { duelId, me: ANA });
    expect((await watch(t, duelId)).state).toBe("live");
  });
});

describe("what a word is worth", () => {
  it("is always fair: nothing knocks a fresh player out", () => {
    for (const w of STARTER) {
      const hit = duelHit(w, []);
      expect(hit.amount + hit.feeds + hit.stings).toBeGreaterThan(0);
      expect(Math.max(hit.amount, hit.stings)).toBeLessThan(FULL / 2);
    }
  });
});
