import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { duelHit, FULL, READY_MS } from "../shared/duel";
import { BREAK, costOf, COUNTDOWN_MS, MANA, manaCost, manaNow, pour } from "../shared/mana";
import { HYPE } from "../shared/hype";
import { FIST, FISTS } from "../shared/items";
import { FIGHT_WORDS } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789", BO = "player-key-bo-01234567890";

describe("what words cost", () => {
  it("is little for a fist and most of the bar for the end of the world", () => {
    for (const w of ["uppercut", "fireball", "sword slash", "machine gun", "frozen trout"]) expect(manaCost(wordWeapon(w)), w).toBeLessThanOrEqual(25);
    for (const w of ["domain expansion", "dimension slash", "spirit bomb", "meteor strike", "grand piano", "nuke"]) expect(costOf(w) ?? manaCost(wordWeapon(w)), w).toBe(MANA.big);
    expect(costOf("wings")).toBe(MANA.boost);
    // Only the armory knows.
    expect(costOf("angry librarian")).toBeNull();
  });
  it("leaves most fighting words affordable at the first bell", () => {
    expect(FIGHT_WORDS.filter((w) => costOf(w)! <= MANA.start).length).toBeGreaterThan(FIGHT_WORDS.length * 0.8);
  });
  it("pays for a big one with damage", () => {
    expect(duelHit(wordWeapon("meteor strike"), []).amount).toBeGreaterThan(duelHit(wordWeapon("uppercut"), []).amount * 1.5);
  });
  it("comes back with time, not before the round, and never above the brim", () => {
    expect(manaNow(undefined, 1000, 0)).toBe(MANA.start);
    expect(manaNow(undefined, 1000, 3000)).toBe(MANA.start + 2 * MANA.rate);
    expect(manaNow(undefined, 0, 1e6)).toBe(MANA.full);
    expect(manaNow(pour(undefined, 0, 4000, -30), 0, 5000)).toBe(MANA.start + 4 * MANA.rate - 30 + MANA.rate);
  });
});

describe("how fast it comes back", () => {
  it("is slow enough that words have to be chosen, even for somebody who never stops punching", () => {
    const punches = (FIST.mana * FISTS.length) / FISTS.reduce((sum, f) => sum + f.pace, 0);
    expect(MANA.full / MANA.rate).toBeGreaterThanOrEqual(30);
    expect(MANA.full / (MANA.rate + punches)).toBeGreaterThanOrEqual(20);
  });
});

describe("big attacks in a match", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  async function ring() {
    const t = convexTest(schema, modules);
    limiterTest.register(t);
    const { duelId } = await t.mutation(api.duels.find, { me: ANA, nickname: "Ana", outfit: FIRST_OUTFIT });
    await t.mutation(api.duels.find, { me: BO, nickname: "Bo", outfit: FIRST_OUTFIT });
    vi.setSystemTime(Date.now() + READY_MS + 10);
    const later = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000);
    const say = (me: string, shout: string) => t.action(api.duelWords.say, { duelId, me, shout, bot: false });
    const words = () => t.query(api.duelWords.recent, { duelId, me: ANA });
    const score = async () => (await t.query(api.duels.watch, { duelId, me: ANA }))!;
    const mana = async (seat: number) => {
      const s = await score();
      return Math.round(manaNow(s.players[seat]!.mana, s.since, Date.now()));
    };
    /** The crowd is wild about both. */
    const thrill = (points: number = HYPE.full, used = 0) => t.run(async (ctx) => {
      const d = (await ctx.db.get("duels", duelId))!;
      await ctx.db.patch("duels", duelId, { players: d.players.map((p) => ({ ...p, hype: { points, used } })) });
    });
    await thrill();
    const land = (me: string, castId: Id<"casts">, share = 1) => t.mutation(api.duelBlows.land, { duelId, me, castId, share });
    return { t, duelId, later, say, words, score, mana, land, thrill };
  }

  it("needs mana, and an unaffordable word stays free", async () => {
    const r = await ring();
    await r.say(ANA, "uppercut");
    expect(await r.say(ANA, "meteor strike")).toEqual({ status: "dry", name: "Meteor Strike", need: MANA.big });
    expect((await r.score()).usedKeys).toHaveLength(1);
    const before = await r.mana(0);
    r.later(8);
    expect(await r.say(ANA, "meteor strike")).toEqual({ status: "said" });
    expect(await r.mana(0)).toBe(before + 8 * MANA.rate - MANA.big);
  });

  it("announces when it goes off, and enough damage before that breaks it", async () => {
    const r = await ring();
    r.later(10);
    await r.say(ANA, "meteor strike");
    const big = (await r.words())[0]!;
    expect(big.goesAt).toBe(Date.now() + COUNTDOWN_MS);
    await r.say(BO, "uppercut");
    const fist = (await r.words()).at(-1)!, before = await r.mana(1);
    expect(fist.worth!.amount).toBeGreaterThan(BREAK);
    await r.land(ANA, fist.id, 0.2);
    expect((await r.score()).players[0]!.strain).toBeGreaterThan(0);
    await r.land(ANA, fist.id);
    expect((await r.words())[0]!.outcome).toBe("broken");
    expect(await r.mana(1)).toBe(Math.min(MANA.full, before + MANA.broke));
    // Nothing is left of it.
    r.later(4);
    await r.land(BO, big.id);
    expect((await r.score()).players[1]!.hp).toBe(FULL);
  });

  it("cannot be broken any more once it has gone off", async () => {
    const r = await ring();
    r.later(10);
    await r.say(ANA, "meteor strike");
    await r.say(BO, "uppercut");
    const [big, fist] = await r.words();
    r.later(3.1);
    await r.land(ANA, fist!.id);
    await r.land(BO, big!.id);
    expect((await r.words())[0]!.outcome).toBeNull();
    expect((await r.score()).players[1]!.hp).toBe(FULL - big!.worth!.amount);
  });
});
