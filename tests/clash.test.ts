import limiterTest from "@convex-dev/rate-limiter/test";
import workflowTest from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { FULL, READY_MS } from "../shared/duel";
import { elapsed, STOP_INTRO_MS, STOP_MS } from "../shared/halt";
import { HYPE } from "../shared/hype";
import { FIST, FISTS } from "../shared/items";
import { COUNTDOWN_MS, MANA, manaNow } from "../shared/mana";
import { FIGHT_WORDS } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";
import { isDomain, LAWS, priceIn, REALM, worldOf } from "../shared/realm";
import { bite, dripping, reasonOf, WET } from "../shared/reasons";
import { breakthrough, headStart, matchup, STRUGGLE, winnerOf } from "../shared/struggle";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789", BO = "player-key-bo-01234567890";

describe("why you would say this and not that", () => {
  it("gives every fighting word a reason, and many different ones", () => {
    const reasons = FIGHT_WORDS.map((w) => wordWeapon(w)).filter((r) => !r.boost && r.atk !== "guard").map(reasonOf);
    expect(reasons.every(Boolean)).toBe(true);
    expect(new Set(reasons).size).toBeGreaterThan(12);
  });
  it("knows what the famous ones do", () => {
    const why = (w: string) => reasonOf(wordWeapon(w));
    expect([why("fireball"), why("domain expansion"), why("dimension slash"), why("black hole"), why("spirit bomb"), why("wings")]).toEqual(["burn", "realm", "sever", "void", "spirit", null]);
  });
  it("makes lightning worse on wet skin, and finds the gap in armor", () => {
    expect(bite(wordWeapon("lightning strike"), [], ["soak"])).toBe(WET);
    expect(bite(wordWeapon("fireball"), ["armor"], [])).toBeLessThan(1);
    expect(bite(wordWeapon("dimension slash"), ["armor"], [])).toBe(1);
    expect(dripping(["burn", "venom"])).toBe(3);
  });
});

describe("the math of a struggle", () => {
  it("lets water start ahead of fire", () => {
    expect(matchup("water", "fire").edge).toBe(1);
    expect(headStart({ amount: 40, el: "fire" }, { amount: 40, el: "water" })).toBe(-STRUGGLE.element);
    expect(winnerOf(1)).toBeNull();
    expect(breakthrough(40, 26)).toBeGreaterThan(breakthrough(40, 3));
  });
  it("lets no law hurt anybody by itself", () => {
    expect(LAWS.flatMap((l) => Object.keys(l)).filter((k) => !["name", "tells", "deals", "cost", "pace", "fists", "heals", "tax"].includes(k))).toEqual([]);
  });
  it("makes words cheap at home", () => {
    const realm = { world: worldOf(wordWeapon("domain expansion")), name: "", from: 0, until: 10, hurt: 0 };
    expect(isDomain(wordWeapon("domain expansion"))).toBe(true);
    expect(priceIn(20, realm, null, 5)).toBe(20 * REALM.cost);
    expect(priceIn(20, realm, null, 11)).toBe(20);
  });
});

describe("domains, struggles and fists in a match", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  async function ring() {
    const t = convexTest(schema, modules);
    limiterTest.register(t);
    workflowTest.register(t);
    const { duelId } = await t.mutation(api.duels.find, { me: ANA, nickname: "Ana", outfit: FIRST_OUTFIT });
    await t.mutation(api.duels.find, { me: BO, nickname: "Bo", outfit: FIRST_OUTFIT });
    vi.setSystemTime(Date.now() + READY_MS + 10);
    const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);
    later(12);
    /** The crowd is wild about both. */
    const thrill = (points: number = HYPE.full, used = 0) => t.run(async (ctx) => {
      const d = (await ctx.db.get("duels", duelId))!;
      await ctx.db.patch("duels", duelId, { players: d.players.map((p) => ({ ...p, hype: { points, used } })) });
    });
    await thrill();
    const say = (me: string, shout: string) => t.action(api.duelWords.say, { duelId, me, shout, bot: false });
    const words = () => t.query(api.duelWords.recent, { duelId });
    const score = async () => (await t.query(api.duels.watch, { duelId, me: ANA }))!;
    const push = (me: string, force: number) => t.mutation(api.duelClash.push, { duelId, me, bot: false, force });
    const close = async () => t.mutation(internal.duelClash.close, { duelId, at: (await score()).struggle!.at });
    const land = (me: string, castId: Id<"casts">, share = 1) => t.mutation(api.duelBlows.land, { duelId, me, castId, share });
    const punch = (me: string, step: number) => t.mutation(api.duelItems.punch, { duelId, me, bot: false, step });
    return { t, duelId, later, say, words, score, push, close, land, punch, thrill };
  }
  /** Both speak a big one, and the clock stands at the moment they meet. */
  async function meeting(a: string, b: string) {
    const r = await ring();
    await r.say(ANA, a);
    r.later(1);
    await r.say(BO, b);
    const { struggle } = await r.score();
    vi.setSystemTime(struggle!.at);
    return r;
  }

  it("keeps a domain standing, on the side of its owner", async () => {
    const r = await ring();
    await r.say(ANA, "domain expansion");
    r.later(10);
    const { players, since } = await r.score();
    expect(players[0]!.realm!.name).toBe("Domain Expansion");
    const before = manaNow(players[0]!.mana, since, Date.now());
    await r.say(ANA, "uppercut");
    const after = manaNow((await r.score()).players[0]!.mana, since, Date.now());
    expect(before - after).toBeLessThan(MANA.least);
  });

  it("falls when its owner is hurt enough", async () => {
    const r = await ring();
    await r.say(ANA, "domain expansion");
    r.later(10);
    for (const w of ["uppercut", "fireball", "machine gun"]) {
      await r.say(BO, w);
      await r.land(ANA, (await r.words()).at(-1)!.id);
      r.later(3);
    }
    expect((await r.score()).players[0]!.realm).toBeNull();
  });

  it("lets whoever pushes harder break through", async () => {
    const r = await meeting("meteor strike", "black hole");
    r.later(4);
    await r.push(ANA, 20);
    await r.push(BO, 50);
    const { players, struggle } = await r.score();
    expect(struggle!.won).toBe(1);
    expect(players[0]!.hp).toBe(FULL - struggle!.hurts!);
    expect(players[1]!.hp).toBe(FULL);
  });

  it("does not believe in a thousand pushes per second", async () => {
    const r = await meeting("meteor strike", "black hole");
    r.later(0.5);
    await r.push(ANA, 5000);
    const { struggle } = await r.score();
    expect(struggle!.won).toBeUndefined();
    expect(struggle!.force[0]).toBeLessThanOrEqual(0.5 * STRUGGLE.most + 3);
  });

  it("ends when time is up, once, and hurts both when nobody wins", async () => {
    const r = await meeting("meteor strike", "black hole");
    r.later(5);
    const { start } = (await r.score()).struggle!;
    await r.push(ANA, 20 - start);
    await r.push(BO, 20);
    await r.close();
    await r.close();
    const { players, struggle } = await r.score();
    expect(struggle!.won).toBe(-1);
    expect(players.map((p) => p!.hp)).toEqual([FULL - STRUGGLE.tie, FULL - STRUGGLE.tie]);
  });

  it("leaves the arena to the winner of two domains", async () => {
    const r = await ring();
    await r.say(ANA, "domain expansion");
    r.later(9);
    await r.say(BO, "frozen realm");
    const { struggle } = await r.score();
    expect(struggle!.sides.every((s) => s.world !== null)).toBe(true);
    vi.setSystemTime(struggle!.at + 4000);
    await r.push(BO, 50);
    r.later(1);
    const { players } = await r.score();
    expect(players[0]!.realm).toBeNull();
    expect(players[1]!.realm!.name).toBe("Frozen Realm");
  });

  it("lets bare hands hurt, but not faster than hands are", async () => {
    const r = await ring();
    for (let i = 0; i < 12; i++) await r.punch(ANA, i % FISTS.length);
    const { hp } = (await r.score()).players[0]!;
    expect(hp).toBeLessThan(FULL);
    expect(hp).toBeGreaterThanOrEqual(FULL - 2 * Math.max(...FISTS.map((f) => f.hurts)));
    expect(FIST.mana).toBeGreaterThan(0);
  });

  it("opens a domain without hurting anybody", async () => {
    const r = await ring();
    await r.say(ANA, "domain expansion");
    const cast = (await r.words()).at(-1)!;
    expect(cast.worth).toMatchObject({ amount: 0, big: true });
    r.later(6);
    await r.land(BO, cast.id);
    expect((await r.score()).players[1]!.hp).toBe(FULL);
  });

  it("stops time for the rival and for the clock, and hurts nobody", async () => {
    const r = await ring();
    await r.say(ANA, "time stop");
    const { halt, since } = await r.score(), from = (await r.words()).at(-1)!.goesAt! + STOP_INTRO_MS;
    expect(halt).toEqual({ by: 0, from, until: from + STOP_MS });
    expect(Math.abs(from - Date.now() - COUNTDOWN_MS - STOP_INTRO_MS)).toBeLessThan(20);
    vi.setSystemTime(from + 1000);
    const during = await r.score();
    expect(elapsed(during, Date.now())).toBe(from - since);
    expect(await r.say(BO, "uppercut")).toEqual({ status: "closed" });
    expect(await r.say(ANA, "uppercut")).toEqual({ status: "said" });
    vi.setSystemTime(from + STOP_MS + 1000);
    expect(elapsed(await r.score(), Date.now())).toBe(from - since + 1000);
    expect(await r.say(BO, "fireball")).toEqual({ status: "said" });
    expect((await r.score()).players.map((p) => p.hp)).toEqual([FULL, FULL]);
  });

  it("keeps armor, poison and mana for after the stop", async () => {
    const r = await ring();
    await r.say(ANA, "time stop");
    const [cast] = await r.words(), from = cast!.goesAt! + STOP_INTRO_MS, id = cast!.id;
    vi.setSystemTime(from);
    await r.t.run(async (ctx) => {
      const d = (await ctx.db.get("duels", r.duelId))!;
      await ctx.db.patch("duels", r.duelId, { players: d.players.map((p) => ({ ...p, mana: { left: 10, at: from }, boosts: [{ kind: "armor" as const, until: from + 1000 }], ails: [{ kind: "venom" as const, until: from + 2000 }] })) });
    });
    await r.t.mutation(internal.duelAils.pause, { duelId: r.duelId, castId: id });
    vi.setSystemTime(from + STOP_MS + 500);
    const { players, since } = await r.score();
    expect(players.map((p) => p.boosts.filter((b) => b.until > Date.now()).length)).toEqual([0, 1]);
    expect(players.map((p) => p.ails.filter((a) => a.until > Date.now()).length)).toEqual([1, 1]);
    expect(manaNow(players[1]!.mana, since, Date.now())).toBeLessThan(10 + MANA.rate);
  });

  it("believes no dodge before the attack, and none from somebody who is frozen", async () => {
    const r = await ring(), slip = (me: string, castId: Id<"casts">) => r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me, castId, how: "dodge" });
    const edge = (seat: number) => r.t.run(async (ctx) => (await ctx.db.get("duels", r.duelId))!.players[seat]!.edge ?? false);
    await r.say(ANA, "meteor strike");
    const { id, goesAt } = (await r.words()).at(-1)!;
    await slip(BO, id);
    expect(await edge(1)).toBe(false);
    vi.setSystemTime(goesAt! + 900);
    await slip(BO, id);
    expect(await edge(1)).toBe(true);
    r.later(10);
    await r.thrill();
    await r.say(BO, "time stop");
    vi.setSystemTime((await r.score()).halt!.from + 1500);
    await r.say(BO, "fireball");
    await slip(ANA, (await r.words()).at(-1)!.id);
    expect(await edge(0)).toBe(false);
  });

  it("drops an idea that was ready only in the next round, and lets it be said again", async () => {
    const r = await ring(), key = "goose";
    const castId = await r.t.run(async (ctx) => {
      const d = (await ctx.db.get("duels", r.duelId))!, id = await ctx.db.insert("casts", { duelId: r.duelId, seat: 0, round: 1, key, shout: key, state: "forging", final: false, landed: 0 });
      await ctx.db.patch("duels", r.duelId, { usedKeys: [...d.usedKeys, key], round: 2 });
      return id;
    });
    const recipe = wordWeapon("fireball");
    await r.t.mutation(internal.duelWords.armed, { castId, made: { recipe, source: "forged", inventor: "Ana", worldFirst: true } as never });
    const [cast, duel] = await r.t.run(async (ctx) => [await ctx.db.get("casts", castId), await ctx.db.get("duels", r.duelId)] as const);
    expect(cast!.state).toBe("refused");
    expect(duel!.usedKeys).not.toContain(key);
  });

  it("gives the time back when somebody breaks the stop", async () => {
    const r = await ring();
    await r.say(ANA, "time stop");
    await r.say(BO, "uppercut");
    await r.land(ANA, (await r.words()).at(-1)!.id);
    expect(await r.score()).toMatchObject({ halt: null, idle: 0 });
  });

  it("wants a show before a big one, and never a third", async () => {
    const r = await ring();
    await r.thrill(0);
    expect(await r.say(ANA, "meteor strike")).toEqual({ status: "locked", name: "Meteor Strike", filled: 0, spent: false });
    await r.thrill(HYPE.full * 0.7);
    expect(await r.say(ANA, "meteor strike")).toMatchObject({ status: "locked" });
    await r.thrill();
    expect(await r.say(ANA, "meteor strike")).toEqual({ status: "said" });
    expect((await r.score()).players[0]!.hype).toEqual({ points: 0, used: 1 });
    // The answer is cheaper than the question.
    await r.thrill(HYPE.full * 0.7);
    expect(await r.say(BO, "black hole")).toEqual({ status: "said" });
    await r.thrill(500, HYPE.most);
    r.later(20);
    expect(await r.say(BO, "nuke")).toMatchObject({ status: "locked", spent: true });
  });

  it("cheers for whoever hits, kicks and dodges", async () => {
    const r = await ring();
    await r.thrill(0);
    await r.say(BO, "uppercut");
    const cast = (await r.words()).at(-1)!;
    await r.t.mutation(api.duelBlows.outplay, { duelId: r.duelId, me: ANA, castId: cast.id, how: "dodge" });
    expect((await r.score()).players[0]!.hype.points).toBe(HYPE.skill);
    await r.punch(ANA, FISTS.length - 1);
    expect((await r.score()).players[1]!.hype.points).toBeGreaterThan(HYPE.combo);
  });
});
