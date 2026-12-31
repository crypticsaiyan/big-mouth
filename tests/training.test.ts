import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { bookPages, CHAPTERS, pageIdOf } from "../shared/book";
import { boostRecipe } from "../shared/boosts";
import { FULL, READY_MS } from "../shared/duel";
import { costOf, MANA } from "../shared/mana";
import { FIGHT_WORDS, moveRecipe } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";
import { bite, COMBOS, comboOf, openings, reasonOf } from "../shared/reasons";
import { senseOf } from "../shared/sense";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789";

describe("combos", () => {
  it("can be made with words the game suggests", () => {
    for (const c of COMBOS) {
      expect(c.on.some((ail) => FIGHT_WORDS.some((w) => reasonOf(moveRecipe(w)!) === ail)), `${c.title} has a start`).toBe(true);
      for (const w of c.say) {
        expect(comboOf(wordWeapon(w), c.on)?.title, w).toBe(c.title);
        expect(costOf(w), w).not.toBeNull();
      }
    }
  });
  it("hit harder only when the first half sticks", () => {
    const fire = wordWeapon("fireball");
    expect(bite(fire, [], ["venom"])).toBeCloseTo(1.4);
    expect(bite(fire, [], ["soak"])).toBe(1);
    expect(bite(wordWeapon("body slam"), [], ["chill"])).toBeCloseTo(1.4);
    expect(comboOf(wordWeapon("wings"), ["burn"])).toBeNull();
    expect(openings(["burn", "soak"]).map((c) => c.next)).toEqual(["lightning", "wind"]);
  });
});

describe("the attack book", () => {
  const pages = bookPages();
  it("has every suggested attack once, in a chapter, and all of them work", () => {
    expect(new Set(pages.map((p) => p.id)).size).toBe(pages.length);
    expect(CHAPTERS.every((c) => pages.filter((p) => p.chapter === c).length > 4)).toBe(true);
    for (const w of FIGHT_WORDS) expect(pages.some((p) => p.id === pageIdOf(moveRecipe(w)!)), w).toBe(true);
    for (const p of pages) expect(senseOf(p.word), p.word).not.toBe("nonsense");
  });
  it("shows the price the game asks", () => {
    for (const p of pages) expect(p.cost, p.word).toBe(costOf(p.word));
  });
  it("finds the page of a word that was said", () => {
    for (const p of pages) {
      const r = moveRecipe(p.word) ?? boostRecipe(p.word) ?? wordWeapon(p.word);
      expect(pageIdOf(r), p.word).toBe(p.id);
    }
  });
});

describe("training", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());

  async function start(training: boolean) {
    const t = convexTest(schema, modules);
    limiterTest.register(t);
    const { duelId } = await t.mutation(api.duels.host, { me: ANA, nickname: "Ana", outfit: FIRST_OUTFIT });
    await t.mutation(api.duels.invite, { duelId, me: ANA, training });
    vi.setSystemTime(Date.now() + READY_MS + 10);
    return {
      t, duelId,
      watch: async () => (await t.query(api.duels.watch, { duelId, me: ANA }))!,
      say: (shout: string) => t.action(api.duelWords.say, { duelId, me: ANA, shout, bot: false }),
      hit: async () => {
        const cast = (await t.query(api.duelWords.recent, { duelId, me: ANA })).at(-1)!;
        await t.mutation(api.duelBlows.land, { duelId, me: ANA, castId: cast.id, share: 1 });
        return cast.worth!.amount;
      },
    };
  }

  it("lets the same word work again, for free and for the same damage", async () => {
    const { say, hit, watch } = await start(true), worth = [];
    for (let i = 0; i < 3; i++) {
      expect((await say("body slam")).status).toBe("said");
      worth.push(await hit());
      vi.setSystemTime(Date.now() + 2500);
    }
    expect(new Set(worth).size).toBe(1);
    const score = await watch();
    expect(score).toMatchObject({ training: true, usedKeys: [], round: 1 });
    expect(score.players[0]!.mana.left).toBe(MANA.full);
  });

  it("gives as many megas as anybody wants, and the dummy always gets up", async () => {
    const { say, hit, watch } = await start(true);
    for (let i = 0; i < 6; i++) {
      expect((await say("falling piano")).status).toBe("said");
      vi.setSystemTime(Date.now() + 6500);
      await hit();
      vi.setSystemTime(Date.now() + 2500);
    }
    const score = await watch();
    expect(score).toMatchObject({ state: "live", round: 1 });
    expect(score.players.map((p) => p.kos)).toEqual([0, 0]);
    expect(score.players[1]!.hp).toBeGreaterThan(0);
    expect(score.players[1]!.hp).toBeLessThanOrEqual(FULL);
  });

  it("changes nothing in a real match against the bot", async () => {
    const { say, hit, watch } = await start(false);
    await say("body slam");
    await hit();
    expect((await say("body slam")).status).toBe("repeat");
    const score = await watch();
    expect(score.training).toBe(false);
    expect(score.players[0]!.mana.left).toBeLessThan(MANA.full);
  });
});
