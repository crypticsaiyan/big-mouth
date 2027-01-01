import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { BACK_MS, FULL, GONE_MS, LAST_WORD_MS, READY_MS, RIPOSTE } from "../shared/duel";
import { HYPE } from "../shared/hype";
import { FISTS, itemOf } from "../shared/items";
import { COUNTDOWN_MS, MANA, OPENING_MS } from "../shared/mana";
import { FIRST_OUTFIT } from "../shared/outfit";
import type { Recipe } from "../shared/recipe";
import { RUMBLE } from "../shared/rumble";

const modules = import.meta.glob("../convex/**/*.ts");
const player = (i: number) => ({ me: "private-player-key-12345678-" + i, nickname: "Guest " + i, outfit: FIRST_OUTFIT });
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);
const seats = Array.from({ length: RUMBLE.seats }, (_, i) => i);
type Player = Doc<"duels">["players"][number];

function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  return t;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function lobby(humans = 1) {
  const t = world();
  const find = (i: number) => t.mutation(api.rumble.find, player(i));
  const { duelId, code } = await find(0);
  for (let i = 1; i < humans; i++) expect(await find(i)).toEqual({ duelId, code });
  const who = (i: number) => ({ duelId, me: player(i).me });
  const score = async (i = 0) => (await t.query(api.duels.watch, who(i)))!;
  const beat = (i: number) => t.mutation(api.duels.beat, who(i));
  const leave = (i: number) => t.mutation(api.duels.leave, who(i));
  const fill = async (keep = seats.slice(0, humans)) => {
    for (let i = 0; i < 3; i++) {
      later(6000);
      for (const seat of keep) await beat(seat);
    }
    later(RUMBLE.waitMs - 18000);
    await t.mutation(internal.rumble.fill, { duelId, sure: true });
  };
  return { t, duelId, code, who, find, score, beat, leave, fill };
}

async function ring(humans = 6) {
  const room = await lobby(humans);
  const { t, duelId, who, fill } = room;
  if (humans < 6) await fill();
  later(READY_MS + 10);
  const patch = (seat: number, change: Partial<Player>) => t.run(async (ctx) => {
    const duel = (await ctx.db.get("duels", duelId))!;
    await ctx.db.patch("duels", duelId, { players: duel.players.map((p, i) => i === seat ? { ...p, ...change } : p) });
  });
  const thrill = (seat: number, points = HYPE.full) => patch(seat, { hype: { points, used: 0 }, mana: { left: MANA.full, at: Date.now() } });
  const words = () => t.query(api.duelWords.recent, who(0));
  const newest = async () => (await words()).at(-1)!;
  const say = (mine: number, shout: string, target?: number, as = mine) =>
    t.action(api.duelWords.say, { ...who(mine), shout, target, as, bot: false });
  const cast = async (mine: number, shout: string, target?: number, as = mine) => {
    expect(await say(mine, shout, target, as)).toEqual({ status: "said" });
    return newest();
  };
  const land = (mine: number, castId: Id<"casts">, as = mine, share = 1) =>
    t.mutation(api.duelBlows.land, { ...who(mine), as, castId, share, spot: [2, 3] });
  const punch = (mine: number, by: number, as = mine, step = 0) =>
    t.mutation(api.duelItems.punch, { ...who(mine), by, as, step, bot: false });
  const saw = (mine: number, target: number) => t.mutation(api.witness.saw, { ...who(mine), target, casts: [], fists: 80 });
  const judge = (seat: number) => t.mutation(internal.witness.judge, { duelId, seat });
  return { ...room, patch, thrill, words, newest, say, cast, land, punch, saw, judge };
}

describe("a public ring of six", () => {
  it.each([1, 2, 3, 4, 5, 6])("starts with %i humans and fills the rest once", async (n) => {
    const r = await lobby(n);
    const first = await r.score();
    expect(first).toMatchObject({ rumble: true, state: n === 6 ? "live" : "waiting", fillAt: Date.now() + RUMBLE.waitMs });
    expect(first.players).toHaveLength(n);
    if (n < 6) await r.fill();
    await r.t.mutation(internal.rumble.fill, { duelId: r.duelId });
    const score = await r.score();
    expect(score).toMatchObject({ state: "live", keeper: 0, bot: false, round: 1 });
    expect(score.players).toHaveLength(6);
    const bots = score.players.slice(n);
    expect(new Set(bots.map((p) => p.nickname)).size).toBe(6 - n);
    expect(bots.every((p) => p.level && p.nickname.startsWith("Bot "))).toBe(true);
    if (n === 1) expect(bots.map((p) => p.level).sort()).toEqual(["easy", "easy", "hard", "normal", "normal"]);
    expect((await r.t.query(api.armory.showcase, {})).games).toBe(1);
  });

  it("lets somebody who is alone go on without the server, but not before the time is up", async () => {
    const r = await lobby();
    for (let i = 0; i < 3; i++) {
      later(6000);
      await r.beat(0);
    }
    later(RUMBLE.waitMs - 18001);
    expect(await r.t.mutation(api.duels.withdraw, r.who(0))).toBe(false);
    later(1);
    await r.t.mutation(internal.rumble.fill, { duelId: r.duelId });
    expect((await r.score()).state).toBe("waiting");
    expect(await r.t.mutation(api.duels.withdraw, r.who(0))).toBe(true);
    await r.t.mutation(internal.rumble.fill, { duelId: r.duelId, sure: true });
    expect((await r.score()).state).toBe("over");
  });

  it("still takes somebody in the last moment, and bots come for whoever says nothing", async () => {
    const r = await lobby(), last = RUMBLE.waitMs - 18001;
    for (let i = 0; i < 3; i++) {
      later(6000);
      await r.beat(0);
    }
    later(last);
    expect((await r.find(1)).duelId).toBe(r.duelId);
    later(1);
    expect(await r.t.mutation(api.duels.withdraw, r.who(0))).toBe(false);
    await r.t.mutation(internal.rumble.fill, { duelId: r.duelId });
    expect(await r.score()).toMatchObject({ state: "live" });
    const old = await r.find(2);
    for (let i = 0; i < 3; i++) {
      later(6000);
      await r.t.mutation(api.duels.beat, { duelId: old.duelId, me: player(2).me });
    }
    later(last + 10);
    await r.t.mutation(internal.rumble.fill, { duelId: old.duelId });
    expect((await r.find(3)).duelId).not.toBe(old.duelId);
    expect(await r.t.query(api.duels.watch, { duelId: old.duelId })).toMatchObject({ state: "live" });
  });

  it("keeps simultaneous arrivals together and a seventh in the next lobby", async () => {
    const t = world();
    const all = await Promise.all(seats.map((i) => t.mutation(api.rumble.find, player(i))));
    expect(new Set(all.map((r) => r.duelId)).size).toBe(1);
    expect((await t.mutation(api.rumble.find, player(6))).duelId).not.toBe(all[0]!.duelId);
  });

  it("closes an empty room and never seats the same key twice", async () => {
    const r = await lobby();
    const next = await r.find(0);
    expect(next.duelId).not.toBe(r.duelId);
    expect((await r.t.run((ctx) => ctx.db.get("duels", r.duelId)))!.state).toBe("over");
    await r.find(1);
    await Promise.all([r.find(0), r.find(0)]);
    const score = await r.t.query(api.duels.watch, { ...r.who(0), duelId: next.duelId });
    expect(score?.players.map((p) => p.nickname)).toEqual(["Guest 1", "Guest 0"]);
  });

  it("moves seats with their heartbeats and drops stale guests at the bell", async () => {
    const r = await lobby(5);
    await r.beat(4);
    await r.leave(1);
    expect(await r.t.query(api.duels.seat, r.who(4))).toBe(3);
    await r.fill([2, 4]);
    expect(await r.score(4)).toMatchObject({ state: "live", seat: 1, keeper: 0 });
    expect(await r.score(0)).toBeNull();
    const rows = await r.t.run((ctx) => ctx.db.query("seats").collect());
    expect(rows.map((s) => [s.key, s.seat])).toEqual([[player(2).me, 0], [player(4).me, 1]]);
    expect((await r.score(2)).players.filter((p) => p.level)).toHaveLength(4);
  });

  it("runs the scheduled fill even when everyone has gone", async () => {
    const r = await lobby(2);
    await vi.advanceTimersByTimeAsync(RUMBLE.waitMs + 1);
    await r.t.finishInProgressScheduledFunctions();
    expect(await r.t.run((ctx) => ctx.db.get("duels", r.duelId))).toMatchObject({ state: "over", players: [] });
    expect((await r.t.query(api.armory.showcase, {})).games).toBe(0);
  });

  it("keeps duels separate and remembers the level of a practice bot", async () => {
    const r = await lobby();
    const { duelId } = await r.t.mutation(api.duels.find, player(1));
    expect(duelId).not.toBe(r.duelId);
    expect(await r.t.mutation(api.duels.join, { ...player(2), code: r.code })).toBeNull();
    await r.t.mutation(api.duels.invite, r.who(0));
    expect((await r.score()).state).toBe("waiting");
    const me = player(1).me;
    await r.t.mutation(api.duels.invite, { duelId, me, level: "hard" });
    expect(await r.t.query(api.duels.watch, { duelId, me })).toMatchObject({ rumble: false, keeper: 0, players: [{ level: null }, { level: "hard" }] });
  });
});

describe("six reports of one fight", () => {
  it("accepts only your own seat and the keeper's bots, and picks a standing rival", async () => {
    const r = await ring(3);
    expect(await r.say(0, "katana", 2, 1)).toEqual({ status: "closed" });
    expect(await r.say(2, "katana", 2, 4)).toEqual({ status: "closed" });
    const w = await r.cast(0, "uppercut", 4, 4);
    expect(w).toMatchObject({ seat: 4, target: 0 });
    await r.land(0, w.id, 1);
    await r.land(1, w.id, 5);
    await r.land(0, w.id, 4);
    expect((await r.score()).players.every((p) => p.hp === FULL)).toBe(true);
    await r.land(0, w.id, 5);
    expect((await r.score()).players[5]!.hp).toBeLessThan(FULL);
    await r.leave(1);
    expect((await r.cast(2, "fireball", 1)).target).toBe(0);
    expect(await r.t.query(api.duels.watch, { duelId: r.duelId, me: "bot-0" })).toBeNull();
  });

  it("settles a word once per seat and a parry protects just one player", async () => {
    const r = await ring();
    const word = await r.cast(5, "uppercut", 3);
    const parry = () => r.t.mutation(api.duelBlows.outplay, { ...r.who(4), as: 4, castId: word.id, how: "parry" });
    await parry();
    expect((await r.score()).players[5]!.hp).toBe(FULL);
    later(1000);
    await parry();
    await parry();
    for (const i of [3, 2, 4]) {
      await r.land(i, word.id, i, 0.5);
      await r.land(i, word.id, i, 10);
      await r.land(i, word.id);
    }
    const full = word.worth!.amount * RUMBLE.takes;
    const damage = Math.round(-full), splash = Math.round(-full * RUMBLE.splash);
    expect((await r.score()).players.map((p) => p.hp)).toEqual([100, 100, 100 + splash, 100 + damage, 100, 100 - Math.round(full * RIPOSTE)]);
    const result = await r.newest();
    expect(result.fates).toHaveLength(6);
    expect(result.fates![4]).toEqual({ landed: 0, outcome: "parry" });
    expect(result.fates![3]!.landed).toBe(damage);
    expect(result.landed).toBe(damage + splash);
    expect(JSON.stringify([result, await r.score()])).not.toContain("private-player-key");
  });

  it("lets the final swing hit two people in full, once each", async () => {
    const r = await ring();
    const w = await r.cast(2, "katana", 1);
    const item = itemOf(w.recipe as Recipe, w.worth!.amount)!;
    expect(await r.t.mutation(api.duelItems.take, { ...r.who(2), as: 2, bot: false, castId: w.id })).toBe(true);
    later(5000);
    for (const i of [1, 5, 1, 5])
      await r.t.mutation(api.duelItems.hit, { ...r.who(i), as: i, castId: w.id, hits: 1, upto: item.uses });
    const hurt = Math.round(-item.each * RUMBLE.takes);
    expect((await r.score()).players.map((p) => p.hp)).toEqual([100, 100 + hurt, 100, 100, 100, 100 + hurt]);
    expect((await r.newest()).used).toBe(item.uses);
  });

  it("keeps one fist clock per attacker, even when the victim changes", async () => {
    const r = await ring();
    await r.punch(4, 5, 4, 3);
    await r.punch(2, 5, 2, 3);
    await r.punch(2, 3, 2, 3);
    const hp = FULL - Math.round(FISTS[3].hurts * RUMBLE.takes);
    expect((await r.score()).players.map((p) => p.hp)).toEqual([100, 100, hp, 100, hp, 100]);
  });

  it("delivers letters only to the named recipient and relays a keeper's moves", async () => {
    const r = await ring();
    await r.t.mutation(api.signals.send, { ...r.who(5), to: 3, data: "offer" });
    for (const i of seats) {
      const letters = await r.t.query(api.signals.inbox, { ...r.who(i), from: 5 });
      expect(letters.map((l) => l.data)).toEqual(i === 3 ? ["offer"] : []);
    }
    const data = "x".repeat(8000);
    await r.t.mutation(api.moves.put, { ...r.who(0), data });
    await r.t.mutation(api.moves.put, { ...r.who(0), data: data + "x" });
    expect(await r.t.query(api.moves.latest, { ...r.who(5), of: 0 })).toBe(data);
    expect(await r.t.query(api.moves.latest, { ...r.who(7), of: 0 })).toBeNull();
  });
});

describe("one life each", () => {
  it("drops a weapon, breaks the countdown and pays only the attacker", async () => {
    const r = await ring();
    await r.thrill(3);
    const sword = await r.cast(3, "katana");
    await r.t.mutation(api.duelItems.take, { ...r.who(3), bot: false, castId: sword.id });
    const power = await r.cast(3, "time stop");
    await r.patch(3, { hp: 1, boosts: [{ kind: "rage", until: Date.now() + 5000 }] });
    await r.patch(5, { hp: 70 });
    const hit = await r.cast(5, "fireball", 3);
    await r.land(3, hit.id);
    await r.land(3, hit.id);
    const score = await r.score();
    expect(score).toMatchObject({ state: "live", last: 3, halt: null });
    expect(score.players[3]).toMatchObject({ hp: 0, place: 6, by: 5, boosts: [], ails: [], realm: null, strain: 0, gone: false });
    expect(score.players[5]).toMatchObject({ hp: 70 + RUMBLE.prize, kos: 1 });
    const words = await r.words();
    expect(words.find((w) => w.id === sword.id)).toMatchObject({ holder: null, spot: [2, 3] });
    expect(words.find((w) => w.id === power.id)!.outcome).toBe("broken");
    expect(await r.say(3, "uppercut")).toEqual({ status: "closed" });
    await r.leave(3);
    await r.leave(2);
    expect((await r.score()).players[2]).toMatchObject({ place: 5, gone: true, by: null });
  });

  it.each([true, false])("a burn gives its attacker credit only while recent (%s)", async (recent) => {
    const r = await ring();
    const fire = await r.cast(3, "fireball", 1);
    await r.land(1, fire.id);
    if (!recent) later(RUMBLE.creditMs + 1);
    await r.patch(1, { hp: 1, ails: [{ kind: "burn", until: Date.now() + 3000 }] });
    await r.t.mutation(internal.duelAils.tick, { duelId: r.duelId });
    const { players } = await r.score();
    expect(players[1]).toMatchObject({ place: 6, by: recent ? 3 : null });
    expect(players[3]!.kos).toBe(recent ? 1 : 0);
    expect(players[3]!.hp).toBe(FULL);
  });

  it("keeps a spectator in charge until they leave, then hands over the bots", async () => {
    const r = await ring(3);
    await r.patch(0, { hp: 1 });
    await r.punch(0, 2);
    expect((await r.score()).keeper).toBe(0);
    await r.cast(0, "fireball", 2, 4);
    await r.leave(0);
    expect((await r.score()).keeper).toBe(1);
    await r.beat(0);
    expect(await r.say(0, "uppercut", 2, 4)).toEqual({ status: "closed" });
    await r.cast(1, "uppercut", 2, 4);
    expect((await r.score()).players[0]).toMatchObject({ place: 6, gone: true });
  });

  it("ranks the remaining bots by health then knockouts when the last human falls", async () => {
    const r = await ring(2);
    await r.patch(4, { kos: 2 });
    await r.patch(3, { hp: 80, kos: 5 });
    await r.patch(1, { hp: 1 });
    await r.leave(0);
    await r.punch(1, 5);
    const end = await r.score(1);
    expect(end).toMatchObject({ state: "over", winner: 4, last: 1, lastWord: null });
    expect(end.players.map((p) => p.place)).toEqual([6, 5, 3, 4, 1, 2]);
    expect((await r.t.query(api.armory.showcase, {})).knockouts).toBe(0);
  });

  it("gives the last human a last word and counts their knockouts once", async () => {
    const r = await ring(1);
    const word = await r.cast(0, "uppercut", 5);
    for (const i of [3, 2, 1, 5, 4]) {
      await r.patch(i, { hp: 1 });
      await r.land(0, word.id, i);
    }
    const final = await r.score();
    expect(final).toMatchObject({ state: "final", winner: 0, last: 4 });
    expect(final.players.map((p) => p.place)).toEqual([1, 4, 5, 6, 2, 3]);
    const last = await r.cast(0, "fireball", 0);
    expect(last).toMatchObject({ target: 4, final: true });
    expect(await r.score()).toMatchObject({ state: "over", lastWord: last.recipe!.name });
    await r.leave(0);
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    expect(await r.t.query(api.armory.showcase, {})).toMatchObject({ games: 1, knockouts: 5 });
    await expect(r.t.mutation(api.duels.again, { ...player(0), duelId: r.duelId })).rejects.toThrow();
  });

  it("allows the clock to end the last word", async () => {
    const r = await ring();
    for (const i of seats.slice(1)) await r.leave(i);
    expect((await r.score()).state).toBe("final");
    await r.beat(0);
    vi.setSystemTime((await r.score()).since + LAST_WORD_MS);
    expect(Date.now() - (await r.score()).since).toBe(LAST_WORD_MS);
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    expect(await r.score()).toMatchObject({ state: "over", winner: 0, lastWord: null });
  });

  it("moves the keeper on silence and ends even when every browser disappears", async () => {
    const r = await ring(3);
    later(GONE_MS - 8000);
    await r.beat(1);
    await r.beat(2);
    later(8000);
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    expect(await r.score()).toMatchObject({ state: "live", keeper: 1, last: 0 });
    await r.beat(0);
    later(GONE_MS + 1);
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    const end = await r.score();
    expect(end.state).toBe("over");
    expect(end.players.slice(0, 3).every((p) => p.gone)).toBe(true);
    expect(end.players[end.winner!]!.level).toBeTruthy();
  });

  it("still has a winner when the last two people vanish in the same moment", async () => {
    const r = await ring(2);
    for (const seat of [2, 3, 4, 5]) await r.patch(seat, { hp: 0, place: seat + 1 });
    later(GONE_MS + 1);
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    const end = await r.t.run(async (ctx) => (await ctx.db.get("duels", r.duelId))!);
    expect(end.winner).toBeTypeOf("number");
    expect(end.players.map((p) => p.place).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    expect(await r.score()).toMatchObject({ state: "over", winner: end.winner });
  });

  it("waits for a reload before counting a closed page as a loss", async () => {
    const r = await ring(3);
    for (const i of [0, 1]) await r.t.mutation(api.duels.away, r.who(i));
    later(BACK_MS - 100);
    await r.beat(1);
    later(101);
    await r.t.mutation(internal.duels.deserted, { duelId: r.duelId });
    const score = await r.score();
    expect(score).toMatchObject({ state: "live", keeper: 1, last: 0 });
    expect(score.players[0]).toMatchObject({ place: 6, gone: true });
    expect(score.players[1]).toMatchObject({ place: null, gone: false });
  });
});

describe("the whole arena", () => {
  it("queues countdowns without a clash or a discount and replaces a domain only when the next opens", async () => {
    const r = await ring();
    await r.thrill(4);
    await r.thrill(2, HYPE.full * HYPE.answer);
    const first = await r.cast(4, "domain expansion");
    expect(await r.say(2, "frozen realm")).toMatchObject({ status: "locked" });
    await r.thrill(2);
    const next = await r.cast(2, "frozen realm");
    await r.thrill(5);
    const third = await r.cast(5, "spirit bomb");
    expect(next.goesAt).toBe(first.goesAt! + OPENING_MS + COUNTDOWN_MS);
    expect(third.goesAt).toBe(next.goesAt! + OPENING_MS + COUNTDOWN_MS);
    expect((await r.words()).some((w) => w.clash)).toBe(false);
    expect((await r.score()).struggle).toBeNull();
    for (const word of [first, next]) {
      vi.setSystemTime(word.goesAt!);
      await r.t.mutation(internal.duelAils.open, { duelId: r.duelId, castId: word.id });
      const { players } = await r.score();
      expect(players.filter((p) => p.realm)).toHaveLength(1);
      expect(players[word.seat]!.realm?.name).toBe(word.recipe!.name);
    }
  });

  it("stops all five rivals but lets the speaker move", async () => {
    const r = await ring();
    await r.thrill(4);
    const stop = await r.cast(4, "time stop");
    const { halt } = await r.score();
    vi.setSystemTime(halt!.from + 1000);
    await r.t.mutation(internal.duelAils.pause, { duelId: r.duelId, castId: stop.id });
    for (const i of seats.filter((i) => i !== 4)) {
      expect(await r.say(i, "uppercut")).toEqual({ status: "closed" });
      await r.punch(4, i);
      expect((await r.score()).players[i]!.mana.at).toBe(halt!.until);
    }
    expect((await r.score()).players[4]!.hp).toBe(FULL);
    await r.cast(4, "uppercut");
  });

  it("requires two independent disputes and gives both time for an appeal", async () => {
    const r = await ring();
    later(6000);
    await r.saw(2, 4);
    await r.saw(2, 4);
    later(4001);
    await r.judge(4);
    expect((await r.score()).players[4]!.place).toBeNull();
    await r.saw(5, 4);
    await r.judge(4);
    expect((await r.score()).players[4]!.place).toBeNull();
    later(4001);
    await r.judge(4);
    expect(await r.score()).toMatchObject({ state: "live", disputed: false, last: 4 });
    expect((await r.score()).players[4]).toMatchObject({ place: 6, hp: 0 });
  });

  it("accepts one human witness against a bot, except its keeper", async () => {
    const r = await ring(2);
    later(6000);
    await r.saw(0, 5);
    later(4001);
    await r.judge(5);
    expect((await r.score()).players[5]!.place).toBeNull();
    await r.saw(1, 5);
    later(4001);
    await r.judge(5);
    expect((await r.score()).players[5]!.place).toBe(6);
  });
});

describe("records and cleanup", () => {
  it("shows 24 recent words, records every human once and leaves the bots out", async () => {
    const r = await ring(2);
    const first = await r.cast(0, "uppercut", 3);
    await r.t.run(async (ctx) => {
      const original = (await ctx.db.get("casts", first.id))!;
      for (let i = 1; i < 30; i++) {
        await ctx.db.insert("casts", {
          duelId: r.duelId, round: 1, seat: i % 6, key: "hit " + i, shout: "hit " + i,
          landed: 0, final: false, state: "ready", source: "starter", recipe: original.recipe, worth: original.worth,
          fates: original.fates, target: (i + 1) % 6,
        });
      }
      const at = Date.now(), said = { key: "hit", base: "fist", atk: "swing" as const, hurts: true, at };
      for (const seat of [0, 1]) {
        const diary = await ctx.db.query("diaries").withIndex("by_duel", (q) => q.eq("duelId", r.duelId).eq("seat", seat)).unique();
        if (diary) await ctx.db.delete("diaries", diary._id);
        await ctx.db.insert("diaries", { duelId: r.duelId, seat, words: [said, said, said, said, said] });
      }
    });
    const words = await r.words();
    expect(words).toHaveLength(24);
    expect(words[0]!.key).toBe("hit 6");
    expect(JSON.stringify(words)).not.toContain("private-player-key");
    vi.stubEnv("SUPERMEMORY_API_KEY", "test");
    later(Math.max(45_000, GONE_MS + 1));
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    await r.t.mutation(internal.duels.clock, { duelId: r.duelId });
    const enrolled = await r.t.run((ctx) => ctx.db.query("regulars").collect());
    const jobs = await r.t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    const tapes = jobs.filter((job) => job.name.includes("tapes:keep"));
    const keys = [player(0).me, player(1).me];
    expect(enrolled.map((row) => row.playerKey).sort()).toEqual(keys);
    expect(tapes.map((job) => job.args[0].playerKey).sort()).toEqual(keys);
  });

  it("clears every seat, heartbeat and pair of witnesses when the match expires", async () => {
    const r = await ring();
    for (const i of seats) {
      await r.beat(i);
      for (const j of seats) if (i !== j) await r.saw(i, j);
    }
    expect(await r.t.run((ctx) => ctx.db.query("sightings").collect())).toHaveLength(30);
    later(25 * 60 * 60 * 1000);
    await r.t.mutation(internal.sweep.fights, {});
    for (const name of ["duels", "seats", "heartbeats", "sightings"] as const)
      expect(await r.t.run((ctx) => ctx.db.query(name).collect())).toEqual([]);
  });
});
