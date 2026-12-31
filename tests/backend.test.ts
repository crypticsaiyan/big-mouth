import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { BOSS_ORDER, BOSSES, type BossId } from "../shared/bosses";
import { moveRecipe } from "../shared/moves";
import { FIRST_OUTFIT } from "../shared/outfit";
import { resolveHit } from "../shared/power";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ME = "player-key-0123456789abcdef";
const OTHER = "other-key-0123456789abcdefg";

function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  return t;
}
type World = ReturnType<typeof world>;
const begin = (t: World, me = ME, boss: BossId = "rustalot") => t.mutation(api.runs.start, { me, nickname: "Priya", boss });
const say = (t: World, runId: Awaited<ReturnType<typeof begin>>, shout: string, final = false, me = ME) => t.action(api.forge.say, { runId, me, shout, final });
const recipe = { ...wordWeapon("wet sock"), parts: [{ shape: "boot" as const, at: [0, 0, 0], size: [1, 1, 1], rot: [0, 0, 0], color: "#ffffff" }] };

/** A pretend AssemblyAI gateway that answers with a valid recipe. */
function gateway(reply: () => string) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    return new Response(JSON.stringify({ choices: [{ message: { content: reply() } }] }));
  });
  return calls;
}

beforeEach(() => vi.stubEnv("ASSEMBLYAI_API_KEY", "test"));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const SOCK = JSON.stringify({ ok: true, name: "Wet Sock", base: "sock", atk: "swing", el: "water", mat: "cloth", size: 2, wt: 1, n: 1, tags: ["cloth", "gross"], line: "Squelch.", parts: ["boot 0 0 0 1 1 1 0 0 0 ffffff", "drop 0 1 0 .3 .3 .3 0 0 0 5fd3ff"] });

describe("saying things", () => {
  it("enforces the no-repeat rule on the server", async () => {
    const t = world();
    const run = await begin(t);
    expect(await say(t, run, "frozen trout")).toMatchObject({ status: "ready", source: "starter" });
    expect(await say(t, run, "Um, a big frozen trout!!")).toMatchObject({ status: "repeat" });
  });

  it("credits the first player ever to say something, then never asks the AI again", async () => {
    const t = world();
    const calls = gateway(() => SOCK);
    expect(await say(t, await begin(t), "sock cannon")).toMatchObject({ source: "forged", worldFirst: true, inventor: "Priya" });
    const second = await t.mutation(api.runs.start, { me: OTHER, nickname: "Sam", boss: "rustalot" });
    expect(await say(t, second, "sock cannons", false, OTHER)).toMatchObject({ source: "armory", worldFirst: false, inventor: "Priya" });
    expect(calls).toHaveLength(1);
    expect((await t.query(api.armory.showcase)).count).toBe(1);
  });

  it("gives two simultaneous inventors one winner", async () => {
    const t = world();
    const args = { key: "sock cannon", recipe, forgeMs: 1, model: "m" };
    const both = await Promise.all([t.mutation(internal.armory.invent, { ...args, inventor: "A" }), t.mutation(internal.armory.invent, { ...args, inventor: "B" })]);
    expect(both.filter((r) => r.worldFirst)).toHaveLength(1);
    expect(both[0].inventor).toBe(both[1].inventor);
  });

  it("falls back to the word itself when the AI talks nonsense, and does not save it", async () => {
    const t = world();
    gateway(() => "I would be happy to help!");
    expect(await say(t, await begin(t), "sock cannon")).toMatchObject({ status: "ready", source: "word" });
    expect((await t.query(api.armory.showcase)).count).toBe(0);
  });

  it("refuses rude words without calling the AI, and refunds ideas the AI refuses", async () => {
    const t = world();
    const run = await begin(t);
    const calls = gateway(() => '{"ok":false}');
    expect(await say(t, run, "shit cannon")).toEqual({ status: "refused" });
    expect(calls).toHaveLength(0);
    expect(await say(t, run, "some famous person")).toEqual({ status: "refused" });
    expect((await t.run((ctx) => ctx.db.get("runs", run)))!.usedKeys).toEqual([]);
  });

  it("does not let anyone act on someone else's run", async () => {
    const t = world();
    const run = await begin(t);
    await expect(say(t, run, "frozen trout", false, OTHER)).rejects.toThrow("not your run");
  });

  it("stops calling the AI when one player goes too fast", async () => {
    const t = world();
    let n = 0;
    const calls = gateway(() => SOCK.replace("Wet Sock", `Thing ${n++}`));
    const run = await begin(t);
    const words = "apple brick candle domino engine feather garlic hammock igloo jigsaw kettle lantern mirror napkin oyster pickle quilt ribbon saddle teapot urchin violin".split(" ");
    for (const w of words) await say(t, run, `${w} cannon`);
    expect(calls.length).toBe(18);
  });
});

describe("one fight against the boss of your choice", () => {
  const stateOf = async (t: World, run: Awaited<ReturnType<typeof begin>>) => (await t.run((ctx) => ctx.db.get("runs", run)))!;
  it.each(BOSS_ORDER)("counts every word against %s", async (boss) => {
    const t = world(), run = await begin(t, ME, boss);
    await say(t, run, "fireball");
    const [shot] = await t.run((ctx) => ctx.db.query("shots").collect());
    expect(shot).toMatchObject({ runId: run, bossId: boss, damage: resolveHit(moveRecipe("fireball")!, BOSSES[boss], []).amount });
  });
  it("is over for good once it is lost", async () => {
    const t = world(), run = await begin(t);
    await t.mutation(api.runs.advance, { runId: run, me: ME, to: "lost" });
    expect((await stateOf(t, run)).state).toBe("lost");
    expect(await say(t, run, "fireball")).toEqual({ status: "refused" });
    await t.mutation(api.runs.advance, { runId: run, me: ME, to: "won" });
    expect((await stateOf(t, run)).state).toBe("lost");
  });
  it("is won only when the words brought the boss down", async () => {
    const t = world(), run = await begin(t);
    await t.mutation(api.runs.advance, { runId: run, me: ME, to: "won" });
    expect((await stateOf(t, run)).state).toBe("live");
    for (const w of ["water cannon", "lightning strike", "thunder punch", "acid spray"]) await say(t, run, w);
    await say(t, run, "rocket launcher", true);
    await t.mutation(api.runs.advance, { runId: run, me: ME, to: "won" });
    expect((await stateOf(t, run)).state).toBe("won");
  });
});

describe("the number of games", () => {
  const games = async (t: World) => (await t.query(api.armory.showcase)).games;
  it("counts boss fights and matches, not practice with the dummy", async () => {
    const t = world(), who = { nickname: "Ana", outfit: FIRST_OUTFIT };
    await begin(t);
    expect(await games(t)).toBe(1);
    const real = await t.mutation(api.duels.host, { me: ME, ...who });
    expect(await games(t)).toBe(1);
    await t.mutation(api.duels.join, { me: OTHER, nickname: "Ben", outfit: FIRST_OUTFIT, code: real.code });
    expect(await games(t)).toBe(2);
    const dummy = await t.mutation(api.duels.host, { me: ME, ...who });
    await t.mutation(api.duels.invite, { duelId: dummy.duelId, me: ME, training: true });
    expect(await games(t)).toBe(2);
    const bot = await t.mutation(api.duels.host, { me: ME, ...who });
    await t.mutation(api.duels.invite, { duelId: bot.duelId, me: ME });
    expect(await games(t)).toBe(3);
  });
  it("goes on from the totals of the first days", async () => {
    const t = world();
    await t.run(async (ctx) => {
      await ctx.db.insert("totals", { name: "runs", value: 7 });
      await ctx.db.insert("totals", { name: "duels", value: 12 });
    });
    await begin(t);
    expect(await games(t)).toBe(20);
  });
});

describe("what a page may claim", () => {
  const knockouts = async (t: World) => (await t.query(api.armory.showcase)).knockouts;
  it("believes a boss knockout only when the words so far explain it", async () => {
    const t = world(), run = await begin(t);
    await say(t, run, "uppercut", true);
    expect(await knockouts(t)).toBe(0);
    for (const w of ["water cannon", "lightning strike", "acid spray", "sledgehammer"]) await say(t, run, w);
    await say(t, run, "fire dragon", true);
    expect(await knockouts(t)).toBe(1);
    // The same boss does not fall twice.
    await say(t, run, "ice punch", true);
    expect(await knockouts(t)).toBe(1);
  });
  it("gives a word back when the answer of the AI never comes", async () => {
    vi.useFakeTimers();
    const t = world(), run = await begin(t);
    const keys = async () => (await t.run((ctx) => ctx.db.get("runs", run)))!.usedKeys;
    await t.mutation(internal.runs.claim, { runId: run, me: ME, shout: "sock cannon", final: false });
    expect(await keys()).toEqual(["sock cannon"]);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await keys()).toEqual([]);
    // An answer in time keeps it spent.
    gateway(() => SOCK);
    await say(t, run, "sock cannon");
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await keys()).toEqual(["sock cannon"]);
  });
  it("shows only names that are an attack without any doubt", async () => {
    const t = world();
    for (const name of ["Sock Cannon", "Perfect", "Speed Speed Speed"]) await t.mutation(internal.armory.invent, { key: name.toLowerCase(), recipe: { ...recipe, name }, inventor: "A", forgeMs: 1, model: "m" });
    expect((await t.query(api.armory.showcase)).latest).toEqual({ name: "Sock Cannon", inventor: "A" });
  });
});

describe("limits", () => {
  it("stops one connection from opening microphones under a thousand names", async () => {
    const t = world();
    const from = (ip: string, me: string) => t.withRequestMetadata({ ip }).mutation(internal.voice.admit, { me });
    expect(await from("203.0.113.5", "short")).toBe(false);
    let opened = 0;
    for (let i = 0; i < 80; i++) if (await from("203.0.113.5", `player-key-0123456789-${i}`)) opened++;
    expect(opened).toBe(60);
    expect(await from("198.51.100.7", ME)).toBe(true);
  });
});

describe("old fights", () => {
  it("are swept after a day, with everything that belongs to them", async () => {
    vi.useFakeTimers();
    const t = world();
    for (let i = 0; i < 3; i++) await say(t, await begin(t), "uppercut");
    const { duelId } = await t.mutation(api.duels.host, { me: ME, nickname: "Priya", outfit: FIRST_OUTFIT });
    await t.run((ctx) => ctx.db.insert("casts", { duelId, seat: 0, round: 1, key: "jab", shout: "jab", state: "ready", final: false, landed: 0 }));
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    const fresh = await begin(t);
    await say(t, fresh, "uppercut");
    await t.mutation(internal.sweep.fights, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const left = await t.run(async (ctx) => ({ runs: await ctx.db.query("runs").collect(), shots: await ctx.db.query("shots").collect(), duels: await ctx.db.query("duels").collect(), casts: await ctx.db.query("casts").collect() }));
    expect(left.runs.map((r) => r._id)).toEqual([fresh]);
    expect(left).toMatchObject({ shots: [{ runId: fresh }], duels: [], casts: [] });
  });
});
