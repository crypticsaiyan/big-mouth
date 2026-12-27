import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { FULL, GONE_MS, LAST_WORD_MS, READY_MS, ROUND_SECONDS, WAITING_MS } from "../shared/duel";
import { STOP_INTRO_MS, STOP_MS } from "../shared/halt";
import { COUNTDOWN_MS, costOf } from "../shared/mana";
import { STRUGGLE } from "../shared/struggle";
import { FIGHT_WORDS, moveRecipe } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";

const modules = import.meta.glob("../convex/**/*.ts");
const ana = "player-key-ana-0123456789", bo = "player-key-bo-0123456789", cy = "player-key-cy-0123456789";
const as = (me: string) => ({ me, nickname: "Player", outfit: FIRST_OUTFIT });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("ASSEMBLYAI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function match() {
  const t = convexTest({ schema, modules, transactionLimits: true });
  limiterTest.register(t);
  const { duelId, code } = await t.mutation(api.duels.find, as(ana));
  await t.mutation(api.duels.find, as(bo));
  vi.advanceTimersByTime(READY_MS);
  const read = async () => (await t.run((ctx) => ctx.db.get("duels", duelId)))!;
  const patch = async (change: (d: Doc<"duels">) => Partial<Doc<"duels">>) => {
    const values = change(await read());
    await t.run((ctx) => ctx.db.patch("duels", duelId, values));
  };
  const say = (me: string, shout: string) => t.action(api.duelWords.say, { duelId, me, shout, bot: false });
  const words = () => t.query(api.duelWords.recent, { duelId });
  const take = (me: string, castId: Id<"casts">) => t.mutation(api.duelItems.take, { duelId, me, castId, bot: false });
  const land = (me: string, castId: Id<"casts">, share = 1) => t.mutation(api.duelBlows.land, { duelId, me, castId, share });
  const punch = (me: string) => t.mutation(api.duelItems.punch, { duelId, me, bot: false, step: 0 });
  const thrill = () => patch((d) => ({ players: d.players.map((p) => ({ ...p, seenAt: Date.now(), mana: { left: 100, at: Date.now() }, hype: { used: 0, points: 100 } })) }));
  const beat = (me: string) => t.mutation(api.duels.beat, { duelId, me });
  const leave = (me: string) => t.mutation(api.duels.leave, { duelId, me });
  const again = (me: string) => t.mutation(api.duels.again, { ...as(me), duelId });
  const bell = Date.now() + ROUND_SECONDS * 1000;
  const nearBell = async () => {
    vi.setSystemTime(bell - 100);
    await patch((d) => ({ players: d.players.map((p, i) => ({ ...p, kos: 1, hp: i ? 60 : 80, seenAt: Date.now(), hype: { used: 0, points: 100 } })) }));
  };
  return { t, duelId, code, read, patch, say, words, take, land, punch, thrill, beat, leave, again, bell, nearBell };
}

it("keeps a win on health when the winner leaves just after the bell", async () => {
  const r = await match();
  await r.nearBell();
  vi.setSystemTime(r.bell);
  await r.leave(ana);
  expect(await r.read()).toMatchObject({ state: "over", winner: 0, players: [{ kos: 2 }, { kos: 1 }] });
});

it("does not start a new struggle after time is up", async () => {
  const r = await match();
  await r.nearBell();
  await r.say(ana, "meteor strike");
  await r.say(bo, "black hole");
  vi.setSystemTime(r.bell);
  await r.beat(bo);
  expect(await r.read()).toMatchObject({ state: "final", winner: 0 });
});

it("rings the bell even when neither client sends a heartbeat at zero", async () => {
  const r = await match();
  for (let i = 0; i < ROUND_SECONDS / 5; i++) {
    await r.beat(ana);
    await r.beat(bo);
    await vi.advanceTimersByTimeAsync(5000);
    await r.t.finishInProgressScheduledFunctions();
  }
  expect(await r.read()).toMatchObject({ round: 2, state: "live" });
});

it("finishes the last word after both clients disappear", async () => {
  const r = await match();
  await r.patch((d) => ({ players: [{ ...d.players[0]!, kos: 1 }, { ...d.players[1]!, hp: 1 }] }));
  await r.punch(bo);
  expect((await r.read()).state).toBe("final");
  await vi.advanceTimersByTimeAsync(LAST_WORD_MS + 10);
  await r.t.finishInProgressScheduledFunctions();
  expect(await r.read()).toMatchObject({ state: "over", winner: 0 });
});

it("ends a deserted match without waiting for either browser to return", async () => {
  const r = await match();
  await vi.advanceTimersByTimeAsync(GONE_MS + 1);
  await r.t.finishInProgressScheduledFunctions();
  expect((await r.read()).state).toBe("over");
  expect(await r.t.mutation(api.duels.join, { ...as(bo), code: r.code })).toBeNull();
});

it("closes a forgotten rematch before replacing it", async () => {
  const r = await match();
  await r.leave(bo);
  const first = await r.again(ana);
  vi.setSystemTime(Date.now() + WAITING_MS + 1);
  const second = await r.again(bo);
  expect(second.duelId).not.toBe(first.duelId);
  expect((await r.t.run((ctx) => ctx.db.get("duels", first.duelId)))!.state).toBe("over");
  expect(await r.t.mutation(api.duels.join, { ...as(cy), code: first.code })).toBeNull();
  expect(await r.again(ana)).toEqual(second);
});

it("finds an active rival behind a full batch of empty lobbies", async () => {
  const r = await match();
  const id = await r.t.run(async (ctx) => {
    const player = (await ctx.db.get("duels", r.duelId))!.players[0]!;
    const waiting = (n: number, seenAt: number) => ctx.db.insert("duels", { code: String(n), open: true, state: "waiting", bot: false, players: [{ ...player, seenAt }], usedKeys: [], round: 1, since: seenAt });
    for (let i = 0; i < 100; i++) await waiting(i, Date.now() - WAITING_MS - 1);
    return waiting(100, Date.now());
  });
  const made = await r.t.run((ctx) => ctx.runMutation(api.duels.find, as(cy), { transactionLimits: { documentsRead: 50, documentsWritten: 50 } }));
  expect(made.duelId).toBe(id);
});

/** Rejections count towards query limits but cost no word. */
async function rejections(r: Awaited<ReturnType<typeof match>>, count: number) {
  await r.t.run(async (ctx) => {
    for (let i = 0; i < count; i++) await ctx.db.insert("casts", { duelId: r.duelId, seat: 0, round: 1, key: "goose", shout: "goose", state: "refused", final: false, landed: 0 });
  });
}

it("keeps a weapon in both browsers through a long round, including the swap", async () => {
  const r = await match();
  await r.say(ana, "katana");
  const id = (await r.words())[0]!.id;
  await r.take(ana, id);
  vi.setSystemTime(Date.now() + 30_000);
  await rejections(r, 60);
  expect((await r.words()).find((c) => c.id === id)?.holder).toBe(0);
  await r.say(bo, "sword");
  expect(await r.take(ana, (await r.words()).at(-1)!.id)).toBe(true);
  expect((await r.words()).find((c) => c.id === id)).toMatchObject({ holder: null, used: 999 });
});

it("can still disarm a player after forty more words", async () => {
  const r = await match();
  await r.say(ana, "katana");
  const id = (await r.words())[0]!.id;
  await r.take(ana, id);
  await rejections(r, 40);
  await r.say(bo, "whip");
  await r.t.mutation(api.duelBlows.land, { duelId: r.duelId, me: ana, castId: (await r.words()).at(-1)!.id, share: 1 });
  expect((await r.words()).find((c) => c.id === id)?.holder).toBeNull();
});

it("protects a photo finish after two hundred casts", async () => {
  const r = await match();
  await rejections(r, 200);
  await r.say(ana, "uppercut");
  expect(await r.say(bo, "uppercut")).toMatchObject({ status: "repeat", mine: false });
  expect((await r.read()).players[1]!.hp).toBe(FULL);
});

it("keeps the first idea spent past two hundred ideas", async () => {
  const r = await match();
  await r.say(ana, "uppercut");
  await r.patch((d) => ({ usedKeys: [...d.usedKeys, ...Array.from({ length: 199 }, (_, i) => "move" + i)] }));
  await r.say(bo, "fireball");
  expect(await r.say(bo, "uppercut")).toMatchObject({ status: "repeat" });
});

it("still recognizes a second healing boost after two hundred casts", async () => {
  const r = await match();
  await rejections(r, 200);
  await r.say(ana, "health potion");
  await r.say(ana, "bandage");
  expect((await r.words()).at(-1)!.worth).toMatchObject({ stale: true, heals: 14 });
});

it("never accepts a dive parry before the wings are on", async () => {
  const r = await match();
  await r.say(ana, "dragon wings");
  const castId = (await r.words())[0]!.id;
  await r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: bo, castId, how: "parry", upto: 1, spot: [0, 0] });
  expect((await r.read()).players[0]!.hp).toBe(FULL);
});

it("does not pay for two new ideas with the same mana", async () => {
  const r = await match();
  await r.patch((d) => ({ players: d.players.map((p) => ({ ...p, mana: { left: 10, at: Date.now() } })) }));
  const claim = (shout: string) => r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me: ana, bot: false, shout });
  const first = await claim("angry ferret"), second = await claim("angry goose");
  if (!("castId" in first) || !("castId" in second)) throw Error(JSON.stringify([first, second]));
  const made = { recipe: moveRecipe("fireball")! as never, source: "word" as const, worldFirst: false, inventor: "" };
  await r.t.mutation(internal.duelWords.armed, { castId: first.castId, made });
  await r.t.mutation(internal.duelWords.armed, { castId: second.castId, made });
  expect((await r.words()).map((c) => c.state)).toEqual(["ready", "refused"]);
  expect((await r.read()).usedKeys).toEqual([first.key]);
});

async function reserve(r: Awaited<ReturnType<typeof match>>, me = ana, shout = "angry goose") {
  const word = await r.t.mutation(internal.duelWords.claim, { duelId: r.duelId, me, bot: false, shout });
  if (!("castId" in word)) throw Error(JSON.stringify(word));
  return word;
}

const fireball = { recipe: moveRecipe("fireball")! as never, source: "word" as const, worldFirst: false, inventor: "" };

it("releases an abandoned idea without refunding unspent mana or reviving a late answer", async () => {
  const r = await match();
  await r.say(ana, "uppercut");
  const tank = (await r.read()).players[0]!.mana;
  const old = await reserve(r);
  for (let i = 0; i < 4; i++) {
    await r.beat(ana);
    await r.beat(bo);
    await vi.advanceTimersByTimeAsync(5001);
    await r.t.finishInProgressScheduledFunctions();
  }
  expect((await r.words()).at(-1)!.state).toBe("refused");
  expect((await r.read()).players[0]!.mana).toEqual(tank);
  const next = await reserve(r, bo);
  expect(await r.t.mutation(internal.duelWords.armed, { castId: old.castId, made: fireball })).toEqual({ status: "closed" });
  expect((await r.read()).usedKeys).toEqual(["uppercut", next.key]);
  await r.t.mutation(internal.duelWords.armed, { castId: next.castId, made: fireball });
  await vi.advanceTimersByTimeAsync(20_010);
  await r.t.finishInProgressScheduledFunctions();
  expect((await r.words()).map((c) => c.state)).toEqual(["ready", "refused", "ready"]);
  expect((await r.read()).usedKeys).toEqual(["uppercut", next.key]);
});

it("rejects an overdue answer even if the cleanup job is late", async () => {
  const r = await match(), { castId } = await reserve(r);
  vi.setSystemTime(Date.now() + 20_001);
  expect(await r.t.mutation(internal.duelWords.armed, { castId, made: fireball })).toEqual({ status: "closed" });
  expect((await r.read()).usedKeys).toEqual([]);
});

it("retires an abandoned final word by the last bell", async () => {
  const r = await match();
  await r.patch((d) => ({ players: [{ ...d.players[0]!, kos: 1 }, { ...d.players[1]!, hp: 1 }] }));
  await r.punch(bo);
  const { castId } = await reserve(r);
  await vi.advanceTimersByTimeAsync(LAST_WORD_MS + 10);
  await r.t.finishInProgressScheduledFunctions();
  expect(await r.read()).toMatchObject({ state: "over", winner: 0, usedKeys: [] });
  expect((await r.words())[0]!.state).toBe("refused");
  expect(await r.t.mutation(internal.duelWords.armed, { castId, made: fireball })).toEqual({ status: "closed" });
});

it("keeps the earlier disconnect when a late server clock crosses the bell", async () => {
  const r = await match();
  await r.nearBell();
  await r.patch((d) => ({ players: [{ ...d.players[0]!, seenAt: r.bell - GONE_MS - 50 }, d.players[1]!] }));
  vi.setSystemTime(r.bell + 50);
  await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
  expect(await r.read()).toMatchObject({ state: "over", winner: 1, walkover: true });
});

it("does not revive the first player to time out when their beat beats the clock", async () => {
  const r = await match();
  await r.beat(bo);
  vi.setSystemTime(Date.now() + GONE_MS - 1000);
  await r.beat(ana);
  expect(await r.read()).toMatchObject({ state: "over", winner: 1, walkover: true });
});

it("leaving after the opponent timed out still wins", async () => {
  const r = await match();
  await r.beat(bo);
  vi.setSystemTime(Date.now() + GONE_MS - 1000);
  await r.leave(bo);
  expect(await r.read()).toMatchObject({ state: "over", winner: 1, walkover: true });
});

it("does not award a rematch seat to someone else with the code", async () => {
  const r = await match();
  await r.leave(bo);
  const next = await r.again(ana);
  expect(await r.t.mutation(api.duels.join, { ...as(cy), code: next.code })).toBeNull();
  expect(await r.again(bo)).toEqual(next);
});

it("allows only finished matches to open a rematch", async () => {
  const r = await match();
  await expect(r.again(ana)).rejects.toThrow();
  expect((await r.read()).next).toBeUndefined();
});

it("repeated opens of the same seat do not exhaust the next rematch", async () => {
  const r = await match();
  for (let i = 0; i < 10; i++) expect(await r.t.mutation(api.duels.join, { ...as(ana), code: r.code })).toEqual({ duelId: r.duelId, code: r.code });
  await r.leave(bo);
  const next = await r.again(ana);
  for (let i = 0; i < 10; i++) expect(await r.again(ana)).toEqual(next);
  expect(await r.again(bo)).toEqual(next);
});

it("a delayed burn tick from round one cannot burn a fresh wound in round two", async () => {
  const r = await match();
  await r.say(ana, "fireball");
  await r.land(bo, (await r.words())[0]!.id);
  const old = await r.t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").take(10)).find((j) => j.name.includes("duelAils"))!);
  await r.patch((d) => ({ players: [d.players[0]!, { ...d.players[1]!, hp: 1 }] }));
  await r.punch(bo);
  vi.setSystemTime((await r.read()).since);
  await r.say(ana, "poison gas");
  await r.land(bo, (await r.words()).at(-1)!.id);
  const before = await r.read();
  expect(before.players[1]!.ails).toHaveLength(1);
  await r.t.mutation(internal.duelAils.tick, old.args[0]);
  expect(await r.read()).toEqual(before);
  const jobs = await r.t.run((ctx) => ctx.db.system.query("_scheduled_functions").take(10));
  expect(jobs.some((j) => j.name.includes("duelAils") && j.args[0].round === 2)).toBe(true);
});

it("cannot punch, grab or turn a blow around in the middle of pushing", async () => {
  const r = await match();
  await r.thrill();
  await r.say(ana, "uppercut");
  await r.say(bo, "katana");
  const [attack, sword] = await r.words();
  await r.say(ana, "meteor strike");
  await r.say(bo, "black hole");
  const before = await r.read();
  vi.setSystemTime(before.struggle!.at + 2000);
  await r.punch(bo);
  await r.take(bo, sword!.id);
  await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: bo, castId: attack!.id, how: "parry" });
  expect(await r.read()).toEqual(before);
  expect((await r.words())[1]!.holder).toBeNull();
});

it("stopped words and hands can hit again only when time resumes", async () => {
  const r = await match();
  await r.thrill();
  await r.say(bo, "uppercut");
  await r.say(bo, "katana");
  const [attack, sword] = await r.words();
  await r.take(bo, sword!.id);
  await r.say(ana, "time stop");
  const before = await r.read();
  const hit = () => r.t.mutation(api.duelItems.hit, { duelId: r.duelId, me: ana, castId: sword!.id, hits: 1, upto: 1 });
  vi.setSystemTime(before.halt!.from + 2000);
  await r.land(ana, attack!.id);
  await hit();
  expect(await r.read()).toEqual(before);
  vi.setSystemTime(before.halt!.until);
  await r.land(ana, attack!.id);
  await hit();
  expect((await r.words()).slice(0, 2).every((w) => w.landed < 0)).toBe(true);
});

it("cannot parry a dive long after flight ended", async () => {
  const r = await match();
  await r.say(ana, "dragon wings");
  const castId = (await r.words())[0]!.id;
  await r.land(ana, castId);
  vi.setSystemTime((await r.read()).players[0]!.boosts![0]!.until + 3000);
  await r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: bo, castId, how: "parry", upto: 1, spot: [0, 0] });
  expect((await r.read()).players[0]!.hp).toBe(FULL);
});

it("only the part of stopped time inside this round delays its bell", async () => {
  const r = await match();
  vi.setSystemTime(r.bell - COUNTDOWN_MS - STOP_INTRO_MS - 100);
  await r.thrill();
  await r.say(ana, "time stop");
  vi.setSystemTime(r.bell);
  await r.beat(ana);
  expect((await r.read()).round).toBe(1);
  vi.setSystemTime(r.bell + STOP_MS);
  await r.beat(bo);
  expect(await r.read()).toMatchObject({ round: 2, idle: 0 });
  expect((await r.read()).halt).toBeUndefined();
});

it("finishes a struggle that began before the bell, exactly once", async () => {
  const r = await match();
  vi.setSystemTime(r.bell - COUNTDOWN_MS - 100);
  await r.thrill();
  await r.say(ana, "meteor strike");
  await r.say(bo, "black hole");
  const at = (await r.read()).struggle!.at;
  vi.setSystemTime(r.bell);
  await r.beat(ana);
  expect((await r.read()).round).toBe(1);
  vi.setSystemTime(at + STRUGGLE.ms + STRUGGLE.late);
  await r.t.mutation(internal.duelClash.close, { duelId: r.duelId, at });
  await r.beat(bo);
  const score = await r.read();
  expect(score.round).toBe(2);
  expect(score.struggle!.won).toBeDefined();
  await r.t.mutation(internal.duelClash.close, { duelId: r.duelId, at });
  expect(await r.read()).toEqual(score);
});

it.each([true, false])("shows the result of a pending word after twelve newer casts (accepted %s)", async (accepted) => {
  const r = await match();
  await r.thrill();
  const { castId } = await reserve(r, ana, "flying cactus punch");
  expect((await r.words())[0]).toMatchObject({ id: castId, state: "forging" });
  await rejections(r, 12);
  await r.t.mutation(internal.duelWords.armed, { castId, made: accepted ? fireball : null });
  expect((await r.words()).find((w) => w.id === castId)?.state).toBe(accepted ? "ready" : "refused");
});

it("keeps the floor and countdown visible through a rush of later words", async () => {
  const r = await match();
  await r.thrill();
  await r.say(ana, "katana");
  await r.say(bo, "meteor strike");
  const [sword, meteor] = await r.words();
  await rejections(r, 201);
  const words = await r.words();
  expect(words.find((w) => w.id === sword!.id)).toEqual(sword);
  expect(words.find((w) => w.id === meteor!.id)).toEqual(meteor);
  expect(await r.take(bo, sword!.id)).toBe(true);
});

it("a second time stop during the first introduction cannot erase the first one", async () => {
  const r = await match();
  await r.thrill();
  await r.say(ana, "time stop");
  const first = (await r.read()).halt!;
  await vi.advanceTimersByTimeAsync(COUNTDOWN_MS + 100);
  expect(await r.say(bo, "freeze time")).toMatchObject({ status: "said" });
  const second = (await r.words()).at(-1)!;
  expect(second.goesAt).toBeGreaterThan(first.until);
  expect((await r.read()).halt).toEqual(first);
  await vi.advanceTimersByTimeAsync(STOP_INTRO_MS);
  await r.t.finishInProgressScheduledFunctions();
  expect(await r.say(bo, "uppercut")).toMatchObject({ status: "closed" });
  await r.beat(ana);
  await r.beat(bo);
  await vi.advanceTimersByTimeAsync(STOP_MS);
  await r.t.finishInProgressScheduledFunctions();
  expect(await r.read()).toMatchObject({ idle: STOP_MS * 2, halt: { by: 1, cast: second.id, from: second.goesAt! + STOP_INTRO_MS } });
});

it("does not announce a struggle the bell would prevent", async () => {
  const r = await match();
  vi.setSystemTime(r.bell - COUNTDOWN_MS - 800);
  await r.thrill();
  await r.say(ana, "meteor strike");
  const first = (await r.words())[0]!;
  vi.setSystemTime(first.goesAt! - 100);
  await r.say(bo, "black hole");
  expect((await r.read()).struggle).toBeUndefined();
  expect((await r.words())[0]).toMatchObject({ clash: false, goesAt: first.goesAt });
  vi.setSystemTime(first.goesAt! + 200);
  await r.land(bo, first.id);
  expect((await r.read()).players[1]!.hp).toBeLessThan(FULL);
});

it.each(["domain expansion", "time stop", "meteor strike"])("clears a pending %s and its timers on a knockout", async (shout) => {
  const r = await match();
  await r.thrill();
  await r.say(ana, shout);
  const attack = (await r.words())[0]!;
  expect(attack.goesAt).toBeGreaterThan(Date.now());
  await r.patch((d) => ({ players: [{ ...d.players[0]!, hp: 1 }, d.players[1]!] }));
  await r.punch(ana);
  const next = await r.read();
  expect(next).toMatchObject({ round: 2, idle: 0, ticking: false, players: [{ hp: FULL }, { hp: FULL, kos: 1 }] });
  expect(next.players[0]!.realm ?? next.players[0]!.charge ?? next.halt ?? next.struggle).toBeUndefined();
  await vi.advanceTimersByTimeAsync(next.since - Date.now() + 100);
  await r.t.finishInProgressScheduledFunctions();
  await r.land(bo, attack.id);
  expect(await r.read()).toEqual(next);
});

it("leaves a queued time stop broken when the earlier stop ends", async () => {
  const r = await match();
  await r.thrill();
  await r.say(ana, "time stop");
  await vi.advanceTimersByTimeAsync(COUNTDOWN_MS + 100);
  await r.say(bo, "freeze time");
  await vi.advanceTimersByTimeAsync(STOP_INTRO_MS);
  await r.t.finishInProgressScheduledFunctions();
  await r.say(ana, "uppercut");
  await r.land(bo, (await r.words()).at(-1)!.id);
  expect((await r.words())[1]!.outcome).toBe("broken");
  await vi.advanceTimersByTimeAsync(STOP_MS);
  await r.t.finishInProgressScheduledFunctions();
  expect((await r.read()).idle).toBe(STOP_MS);
});

it("closes waiting and intro lobbies, even with a second leave or an old invite", async () => {
  const r = await match();
  const lobby = await r.t.mutation(api.duels.host, as(cy));
  await r.t.mutation(api.duels.leave, { duelId: lobby.duelId, me: cy });
  expect(await r.t.mutation(api.duels.join, { ...as(ana), code: lobby.code })).toBeNull();
  await r.leave(ana);
  const next = await r.again(ana);
  await r.again(bo);
  await r.t.mutation(api.duels.leave, { duelId: next.duelId, me: ana });
  await r.t.mutation(api.duels.leave, { duelId: next.duelId, me: bo });
  await r.t.mutation(api.duels.invite, { duelId: next.duelId, me: ana });
  expect(await r.t.query(api.duels.watch, { duelId: next.duelId, me: bo })).toMatchObject({ state: "over", winner: 1, bot: false, walkover: true });
});

it("counts a last word, two departures and a clock only once", async () => {
  const r = await match();
  await r.patch((d) => ({ players: [{ ...d.players[0]!, kos: 1 }, { ...d.players[1]!, hp: 1 }] }));
  await r.punch(bo);
  await Promise.all([r.say(ana, "uppercut"), r.leave(ana), r.leave(bo)]);
  await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
  expect(await r.read()).toMatchObject({ state: "over", winner: 0 });
  const total = await r.t.run((ctx) => ctx.db.query("totals").withIndex("by_name", (q) => q.eq("name", "knockouts")).unique());
  expect(total?.value).toBe(1);
});

it("keeps a last-moment knockout safe from old heals, swings and punches", async () => {
  const r = await match();
  await r.nearBell();
  await r.say(ana, "katana");
  await r.say(bo, "health potion");
  const [sword, heal] = await r.words();
  await r.take(ana, sword!.id);
  await r.patch((d) => ({ players: [{ ...d.players[0]!, kos: 0 }, { ...d.players[1]!, hp: 1 }] }));
  await r.punch(bo);
  const next = await r.read();
  expect(next.round).toBe(2);
  await r.punch(ana);
  await r.land(bo, heal!.id);
  expect(await r.read()).toEqual(next);
  vi.setSystemTime(next.since);
  await r.land(bo, heal!.id);
  await r.t.mutation(api.duelItems.hit, { duelId: r.duelId, me: bo, castId: sword!.id, hits: 1, upto: 1 });
  expect(await r.read()).toEqual(next);
});

it("ignores invalid shares and the wrong reporter, then caps and deduplicates a real hit", async () => {
  const r = await match();
  await r.say(ana, "uppercut");
  const cast = (await r.words())[0]!, before = await r.read();
  await r.land(ana, cast.id);
  for (const share of [NaN, -Infinity, Infinity, -1, 0]) await r.land(bo, cast.id, share);
  expect(await r.read()).toEqual(before);
  await r.land(bo, cast.id, 4);
  const once = await r.read();
  expect(once.players[1]!.hp).toBe(FULL - cast.worth!.amount);
  await r.land(bo, cast.id, 1);
  await r.land(bo, cast.id, 0.5);
  expect(await r.read()).toEqual(once);
});

it("prices a word after two hundred ready casts without loading the whole match", async () => {
  const r = await match();
  await r.say(ana, "health potion");
  const keys = Array.from({ length: 220 }, (_, i) => "word" + i);
  await r.t.run(async (ctx) => {
    const recipe = moveRecipe("uppercut")!;
    for (const key of keys) await ctx.db.insert("casts", { duelId: r.duelId, seat: 0, round: 1, key, shout: key, state: "ready", final: false, landed: 0, recipe: recipe as never });
  });
  await r.patch((d) => ({ round: 4, usedKeys: [...d.usedKeys, ...keys] }));
  const result = await r.t.run((ctx) => ctx.runMutation(internal.duelWords.claim, { duelId: r.duelId, me: ana, bot: false, shout: "bandage" }, { transactionLimits: { documentsRead: 30 } }));
  expect(result.status).toBe("ready");
  expect((await r.words()).at(-1)!.worth).toMatchObject({ stale: true, heals: 14 });
});

it("plays a full round of words and regular heartbeats without hitting a rate limit", async () => {
  const r = await match();
  const affordable = FIGHT_WORDS.filter((w) => (costOf(w) ?? 100) <= 20);
  for (let i = 0; i < ROUND_SECONDS / 2.5; i++) {
    await r.beat(ana);
    await r.beat(bo);
    const shout = affordable[i]!;
    expect(await r.say(i % 2 ? bo : ana, shout), shout).toMatchObject({ status: "said" });
    await vi.advanceTimersByTimeAsync(2500);
    await r.t.finishInProgressScheduledFunctions();
  }
  expect(await r.read()).toMatchObject({ round: 2, state: "live" });
  expect((await r.read()).usedKeys).toHaveLength(ROUND_SECONDS / 2.5);
});

it("continues with a local word when the invention budget runs out", async () => {
  const r = await match();
  for (let i = 0; i < 19; i++) {
    const request = await reserve(r);
    if (i === 18) expect(request.status).toBe("busy");
    await r.t.mutation(internal.duelWords.armed, { castId: request.castId, made: null });
  }
  expect(await r.say(ana, "angry goose")).toEqual({ status: "said" });
  expect((await r.words()).at(-1)).toMatchObject({ state: "ready", source: "word" });
});

it("consumes the mirror and the shot when a bullet is parried", async () => {
  const r = await match();
  await r.say(bo, "mirror");
  await r.land(bo, (await r.words())[0]!.id);
  await r.say(ana, "pistol");
  const castId = (await r.words()).at(-1)!.id;
  await r.take(ana, castId);
  await r.t.mutation(api.duelItems.outplay, { duelId: r.duelId, me: bo, castId, how: "parry", upto: 1, spot: [0, 0] });
  expect((await r.read()).players[1]!.boosts).toEqual([]);
  expect((await r.words()).at(-1)).toMatchObject({ used: 1, holder: 0 });
  await r.t.mutation(api.duelItems.hit, { duelId: r.duelId, me: bo, castId, hits: 1, upto: 1 });
  expect((await r.read()).players[1]!.hp).toBe(FULL);
});

it("ignores old pushes during another struggle", async () => {
  const r = await match();
  await r.thrill();
  await r.say(ana, "meteor strike");
  await r.say(bo, "black hole");
  const before = await r.read();
  vi.setSystemTime(before.struggle!.at + 3000);
  const old = { duelId: r.duelId, me: ana, bot: false, force: 40, at: before.struggle!.at - 20_000 };
  await r.t.mutation(api.duelClash.push, old);
  expect(await r.read()).toEqual(before);
  await r.t.mutation(api.duelClash.push, { ...old, at: before.struggle!.at });
  expect((await r.read()).struggle!.force[0]).toBe(40);
});

it("keeps delayed bare-hand reports in their own round", async () => {
  const r = await match();
  const old = { duelId: r.duelId, round: 1, me: bo, bot: false, step: 0 };
  await r.patch((d) => ({ players: [{ ...d.players[0]!, hp: 1 }, d.players[1]!] }));
  await r.punch(ana);
  vi.setSystemTime((await r.read()).since + 1);
  await r.t.mutation(api.duelItems.punch, old);
  expect((await r.read()).players[1]!.hp).toBe(FULL);
});

it("a roll sent in the previous round cannot put out a new fire", async () => {
  const r = await match();
  const old = { duelId: r.duelId, round: 1, me: bo, bot: false };
  await r.patch((d) => ({ players: [{ ...d.players[0]!, hp: 1 }, d.players[1]!] }));
  await r.punch(ana);
  vi.setSystemTime((await r.read()).since + 1);
  await r.say(ana, "fireball");
  await r.land(bo, (await r.words())[0]!.id);
  expect((await r.read()).players[1]!.ails).toHaveLength(1);
  await r.t.mutation(api.duelAils.putOut, old);
  expect((await r.read()).players[1]!.ails).toHaveLength(1);
});

