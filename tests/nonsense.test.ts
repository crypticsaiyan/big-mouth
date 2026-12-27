import limiterTest from "@convex-dev/rate-limiter/test";
import workflowTest from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";
import { FULL, READY_MS } from "../shared/duel";
import { MANA, manaNow } from "../shared/mana";
import { FIRST_OUTFIT } from "../shared/outfit";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ANA = "player-key-ana-0123456789", BO = "player-key-bo-01234567890";
const NO = '{"ok":false,"why":"nonsense"}';
const yes = (name: string, more = {}) =>
  JSON.stringify({ ok: true, name, base: "thing", atk: "throw", el: "none", mat: "metal", size: 2, wt: 2, n: 1, side: "foe", tags: ["metal"], line: "Ouch.", ...more, parts: ["ball center round 4 red", "cone top round 2 white"] });

/** A pretend AI. Null means that it is down. */
function ai(reply: string | null) {
  const asked: { system: string; user: string }[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const { messages } = JSON.parse(init.body) as { messages: { content: string }[] };
    asked.push({ system: messages[0]!.content, user: messages[1]!.content });
    return reply === null ? new Response("down", { status: 503 }) : new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }));
  });
  return asked;
}
function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  workflowTest.register(t);
  return t;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("ASSEMBLYAI_API_KEY", "test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("nonsense in a match", () => {
  async function ring() {
    const t = world();
    const { duelId } = await t.mutation(api.duels.find, { me: ANA, nickname: "Ana", outfit: FIRST_OUTFIT });
    await t.mutation(api.duels.find, { me: BO, nickname: "Bo", outfit: FIRST_OUTFIT });
    vi.setSystemTime(Date.now() + READY_MS + 10);
    const score = async () => (await t.query(api.duels.watch, { duelId, me: ANA }))!;
    const say = (shout: string) => t.action(api.duelWords.say, { duelId, me: ANA, shout, bot: false });
    const mana = async () => {
      const s = await score();
      return Math.round(manaNow(s.players[0]!.mana, s.since, Date.now()));
    };
    return { t, duelId, score, say, mana, words: () => t.query(api.duelWords.recent, { duelId }) };
  }

  it("costs mana, never less than nothing, and leaves no trace", async () => {
    const r = await ring(), asked = ai(yes("x"));
    expect(await r.say("rabbit")).toEqual({ status: "nonsense" });
    expect(await r.mana()).toBe(MANA.start - MANA.waste);
    for (const w of ["lock", "rabbit", "the lock", "punch myself", "birthday cake"]) expect(await r.say(w), w).toEqual({ status: "nonsense" });
    expect(await r.mana()).toBe(0);
    expect(await r.words()).toEqual([]);
    expect((await r.score()).usedKeys).toEqual([]);
    expect((await r.score()).players.map((p) => p.hp)).toEqual([FULL, FULL]);
    expect(asked).toHaveLength(0);
  });

  it("asks the AI about strange words, and gives the word back when it says no", async () => {
    const r = await ring(), asked = ai(NO);
    expect(await r.say("tax audit")).toEqual({ status: "nonsense" });
    expect(asked[0]!.system).toContain('"why":"nonsense"');
    expect(await r.mana()).toBe(MANA.start - MANA.waste);
    expect((await r.score()).usedKeys).toEqual([]);
    expect(await r.words()).toMatchObject([{ state: "refused", recipe: null }]);
    ai(yes("Tax Audit"));
    expect(await r.say("tax audit")).toEqual({ status: "said" });
    expect((await r.words()).at(-1)).toMatchObject({ state: "ready", recipe: { name: "Tax Audit" } });
  });

  it("takes presents for nonsense, whatever else the AI says about them", async () => {
    const r = await ring();
    ai(yes("Warm Bath", { side: "gift" }));
    expect(await r.say("warm jacuzzi")).toEqual({ status: "nonsense" });
  });

  it("gives only words that smell of an attack a chance when the AI is down", async () => {
    const r = await ring();
    ai(null);
    expect(await r.say("tax audit")).toEqual({ status: "nonsense" });
    expect(await r.say("angry librarian")).toEqual({ status: "said" });
    expect((await r.score()).usedKeys).toEqual(["angry librarian"]);
  });

  it("never lets the AI overrule a real attack, and a thrown cake hurts", async () => {
    const r = await ring(), asked = ai(NO);
    expect(await r.say("Throw a cake!")).toEqual({ status: "said" });
    expect(asked[0]!.system).not.toContain('"why":"nonsense"');
    const cake = (await r.words()).at(-1)!;
    expect(cake).toMatchObject({ recipe: { name: "Cake", side: "foe" }, worth: { side: "foe" } });
    expect(cake.worth!.amount).toBeGreaterThan(0);
  });
});

describe("nonsense against a boss", () => {
  it("is turned away before it reaches the run", async () => {
    const t = world(), asked = ai(NO);
    const runId = await t.mutation(api.runs.start, { me: ANA, nickname: "Ana", mode: "full" });
    const say = (shout: string) => t.action(api.forge.say, { runId, me: ANA, shout, final: false });
    for (const w of ["rabbit", "fridge magnet", "tax audit"]) expect(await say(w), w).toEqual({ status: "nonsense" });
    expect(asked).toHaveLength(1);
    expect((await t.run((ctx) => ctx.db.get("runs", runId)))!.usedKeys).toEqual([]);
    expect(await say("frozen trout")).toMatchObject({ status: "ready", source: "starter" });
  });
});

describe("the old armory", () => {
  it("keeps silly inventions, but nobody sees or gets them", async () => {
    const t = world();
    const recipe = { ...wordWeapon("sock cannon"), parts: [] };
    const add = (name: string) => t.run((ctx) => ctx.db.insert("weapons", { key: name.toLowerCase(), recipe: { ...recipe, name }, inventor: "Old", uses: 9, forgeMs: 1, model: "m", kit: 3 }));
    for (const w of ["Lets Click On It", "Wet Sock", "Sock Cannon"]) await add(w);
    const { newest, favorites } = await t.query(api.armory.showcase);
    expect([newest, favorites].map((l) => l.map((w) => w.name))).toEqual([["Sock Cannon"], ["Sock Cannon"]]);
    const runId = await t.mutation(api.runs.start, { me: ANA, nickname: "Ana", mode: "full" });
    expect(await t.action(api.forge.say, { runId, me: ANA, shout: "wet sock", final: false })).toEqual({ status: "nonsense" });
    expect(await t.run((ctx) => ctx.db.query("weapons").take(9))).toHaveLength(3);
  });
});
