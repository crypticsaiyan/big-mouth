import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { READY_MS } from "../shared/duel";
import { FISTS } from "../shared/items";
import { FIRST_GRAB_MS } from "../shared/pace";
import { FIRST_OUTFIT } from "../shared/outfit";
import type { Fighter } from "../src/engine/duel/fighter";
import type { Line } from "../src/engine/duel/types";
import { Witness } from "../src/engine/duel/witness";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789", BO = "player-key-bo-01234567890";
const as = (me: string) => ({ me, nickname: me === ANA ? "Ana" : "Bo", outfit: FIRST_OUTFIT });
const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

/** What a page that does not play by the rules can still claim. See "What the server trusts" in the README. */
describe("the server does not believe what is too early or too much", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function ring() {
    const t = convexTest(schema, modules);
    limiterTest.register(t);
    const { duelId } = await t.mutation(api.duels.find, as(ANA));
    await t.mutation(api.duels.find, as(BO));
    later(READY_MS + 10);
    const patch = (change: (d: Doc<"duels">) => Partial<Doc<"duels">>) => t.run(async (ctx) => ctx.db.patch("duels", duelId, change((await ctx.db.get("duels", duelId))!)));
    const each = (p: Partial<Doc<"duels">["players"][number]>) => patch((d) => ({ players: d.players.map((x) => ({ ...x, ...p })) }));
    const score = async () => (await t.query(api.duels.watch, { duelId, me: ANA }))!;
    const newest = async () => (await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!;
    const say = async (me: string, shout: string) => {
      expect(await t.action(api.duelWords.say, { duelId, me, shout, bot: false })).toEqual({ status: "said" });
      return (await newest()).id;
    };
    const hp = async () => (await score()).players.map((p) => p.hp);
    const parry = (castId: Id<"casts">) => t.mutation(api.duelBlows.outplay, { duelId, me: BO, castId, how: "parry" });
    const take = (me: string, castId: Id<"casts">) => t.mutation(api.duelItems.take, { duelId, me, castId, bot: false });
    const hit = (castId: Id<"casts">, hits: number, upto: number) => t.mutation(api.duelItems.hit, { duelId, me: BO, castId, hits, upto });
    const land = (me: string, castId: Id<"casts">) => t.mutation(api.duelBlows.land, { duelId, me, castId, share: 1 });
    const saw = (casts: [Id<"casts">, number][], fists = 0) => t.mutation(api.witness.saw, { duelId, me: ANA, casts: casts.map(([cast, seen]) => ({ cast, seen })), fists });
    return { t, duelId, patch, each, score, newest, say, hp, parry, take, hit, land, saw };
  }

  it("takes no parry before the attack can have arrived", async () => {
    const r = await ring(), id = await r.say(ANA, "uppercut");
    await r.parry(id);
    later(300);
    await r.parry(id);
    expect(await r.hp()).toEqual([100, 100]);
    later(700);
    await r.parry(id);
    expect((await r.hp())[0]).toBeLessThan(100);
  });

  it("gives a weapon first to whoever asked for it", async () => {
    const r = await ring(), id = await r.say(ANA, "katana");
    expect(await r.take(BO, id)).toBe(false);
    later(600);
    expect(await r.take(ANA, id)).toBe(true);
    const other = await r.say(ANA, "sword");
    later(FIRST_GRAB_MS);
    expect(await r.take(BO, other)).toBe(true);
  });

  it("empties no weapon faster than its hands can", async () => {
    const r = await ring(), id = await r.say(ANA, "katana");
    await r.take(ANA, id);
    await r.hit(id, 1, 999);
    expect((await r.newest()).used).toBeLessThanOrEqual(2);
    later(10_000);
    await r.hit(id, 9, 999);
    expect((await r.newest()).used).toBe(6);
  });

  it("ends a series with a kick, not with ten of them", async () => {
    const r = await ring(), began = Date.now();
    const punch = (step: number) => r.t.mutation(api.duelItems.punch, { duelId: r.duelId, me: BO, step, bot: false });
    for (let ms = 0; ms < 3000; ms += 100) {
      await punch(FISTS.length - 1);
      later(100);
    }
    const kicks = (100 - (await r.hp())[1]!) / FISTS.at(-1)!.hurts;
    expect(kicks).toBeLessThanOrEqual(3);
    // An honest series still counts in full, also when all of its news arrives together.
    later(5000);
    const before = (await r.hp())[1]!;
    for (const [step] of FISTS.entries()) {
      later(step === 3 ? 700 : 200);
      await punch(step);
    }
    expect(before - (await r.hp())[1]!).toBe(FISTS.reduce((n, f) => n + f.hurts, 0));
    expect(Date.now()).toBeGreaterThan(began);
  });

  it("lets nobody keep a heal or a boost for later", async () => {
    const r = await ring();
    await r.each({ mana: { left: 100, at: Date.now() } });
    const shield = await r.say(BO, "force field"), rage = await r.say(BO, "rage");
    await r.each({ hp: 40 });
    later(60_000);
    await r.land(BO, shield);
    await r.land(BO, rage);
    const bo = (await r.score()).players[1]!;
    expect(bo.hp).toBe(40);
    expect(bo.boosts.filter((b) => b.until > Date.now())).toEqual([]);
  });

  it("lets fire burn for a moment, however often somebody rolls", async () => {
    const r = await ring(), from = Date.now();
    await r.each({ ails: [{ kind: "burn", until: from + 4000 }] });
    const roll = () => r.t.mutation(api.duelAils.putOut, { duelId: r.duelId, me: BO, bot: false });
    for (let i = 0; i < 3; i++) await roll();
    expect((await r.score()).players[1]!.ails).toMatchObject([{ kind: "burn", until: from + 1000 }]);
    await r.each({ ails: [{ kind: "burn", until: from + 4000 }] });
    later(3200);
    await roll();
    expect((await r.score()).players[1]!.ails).toEqual([]);
  });

  const WORDS = ["uppercut", "fireball", "headbutt", "lightning bolt", "ice spike", "poison gas", "roundhouse kick", "shadow slash"];

  it("calls a match off when one side never feels a hit", async () => {
    const r = await ring();
    for (const w of WORDS) {
      await r.each({ mana: { left: 100, at: Date.now() } });
      const id = await r.say(ANA, w);
      later(5000);
      if ((await r.score()).state === "live") await r.saw([[id, 1]]);
    }
    expect((await r.score()).state).toBe("live");
    await r.t.mutation(internal.witness.judge, { duelId: r.duelId, seat: 1 });
    expect(await r.score()).toMatchObject({ state: "over", disputed: true, winner: null });
  });

  it("goes on when the hits are admitted, dodged, or missed on a bad connection now and then", async () => {
    const r = await ring();
    for (const [i, w] of WORDS.entries()) {
      await r.each({ mana: { left: 100, at: Date.now() }, hp: 100 });
      const id = await r.say(ANA, w);
      later(1000);
      if (i % 4 === 0) await r.land(BO, id);
      else if (i % 4 === 1) await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: BO, castId: id, how: "dodge" });
      later(4000);
      await r.saw([[id, 1]]);
    }
    expect((await r.score()).state).toBe("live");
  });

  it("waits for slow news before it calls a match off", async () => {
    const r = await ring(), said: Id<"casts">[] = [];
    for (const w of WORDS) {
      await r.each({ mana: { left: 100, at: Date.now() } });
      said.push(await r.say(ANA, w));
      later(1000);
    }
    await r.saw(said.map((id) => [id, 1]));
    for (const id of said.slice(0, 3)) await r.land(BO, id);
    await r.t.mutation(internal.witness.judge, { duelId: r.duelId, seat: 1 });
    expect((await r.score()).state).toBe("live");
  });

  it("runs a boost in full when time stood still before it could be put on", async () => {
    const r = await ring(), rage = await r.say(BO, "rage"), now = Date.now();
    await r.patch(() => ({ halt: { by: 0, cast: rage, from: now, until: now + 4500 } }));
    later(8000);
    await r.land(BO, rage);
    expect((await r.score()).players[1]!.boosts).toEqual([{ kind: "rage", until: Date.now() + 9000 }]);
  });

  it("lets a witness neither take health nor count the same word twice", async () => {
    const r = await ring(), id = await r.say(ANA, "uppercut");
    for (let i = 0; i < 20; i++) await r.saw([[id, 50]], i ? 0 : 1);
    for (const bad of [NaN, Infinity, -5]) await r.saw([[id, bad]], bad);
    expect(await r.score()).toMatchObject({ state: "live", disputed: false });
    expect(await r.hp()).toEqual([100, 100]);
  });
});

describe("what the attacker sees", () => {
  const stage = () => {
    const told: { casts: [string, number][]; fists: number }[] = [];
    const runner = { at: new Vector3(), vel: new Vector3(), untouchable: false, rolling: 0 }, foe = { runner, parrying: 0 }, line = { silence: 0 };
    const witness = new Witness({ saw: (casts: [string, number][], fists: number) => void told.push({ casts, fists }) } as unknown as Line, foe as unknown as Fighter, () => line.silence);
    const wait = (s: number) => { for (let i = 0; i < s * 20; i++) witness.update(0.05); };
    const near = (p: Vector3) => p.length() < 1.5;
    return { told, runner, foe, line, witness, wait, near };
  };

  it("tells of clear hits only, together and after a while", () => {
    const { told, runner, witness, wait, near } = stage();
    witness.saw("a", 0.5, near);
    witness.saw("a", 0.5, near);
    witness.saw(null, 5, near);
    runner.vel.set(9, 0, 0);
    witness.saw("b", 1, near);
    expect(told).toEqual([]);
    wait(4);
    expect(told).toEqual([{ casts: [["a", 1]], fists: 5 }]);
  });

  it("takes back a parried blow, also when it went out late under another number", () => {
    const { told, witness, wait, near } = stage();
    witness.saw("a", 1, near, 7);
    witness.renumber(7, 9);
    wait(2);
    witness.excuse(9);
    wait(5);
    expect(told).toEqual([]);
  });

  it("knows nothing about somebody who is reloading, but not for a whole match", () => {
    const { told, line, witness, wait, near } = stage();
    line.silence = 3000;
    witness.saw("a", 1, near);
    wait(5);
    expect(told).toEqual([]);
    wait(25);
    witness.saw("b", 1, near);
    wait(5);
    expect(told).toEqual([{ casts: [["b", 1]], fists: 0 }]);
  });

  it("forgives a roll that arrives late, but not a hundred of them", () => {
    const { told, foe, runner, witness, wait, near } = stage();
    witness.saw("a", 1, near);
    wait(0.2);
    runner.rolling = 0.4;
    wait(0.1);
    runner.rolling = 0;
    wait(5);
    expect(told).toEqual([]);
    foe.parrying = 1;
    for (let i = 0; i < 60; i++) {
      witness.saw(`w${i}`, 1, near);
      wait(0.5);
    }
    wait(5);
    expect(told.flatMap((x) => x.casts).length).toBeGreaterThan(10);
  });
});
