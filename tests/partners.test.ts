import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { BOSSES } from "../shared/bosses";
import { duelHit } from "../shared/duel";
import { cheerful, HOT, hotIn, hotLeft, readHot } from "../shared/hotWords";
import { FIRST_OUTFIT } from "../shared/outfit";
import { resolveHit } from "../shared/power";
import { GUARD, noteOf, readTapes, tapesLine } from "../shared/tapes";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ME = "player-key-0123456789abcdef", OTHER = "other-key-0123456789abcdefg";
const NEWS = ["Shark bites surfboard in half", "Robots stack 5,000 boxes", "Storm brings snow to the coast", "Horse walks into a bakery"].map((title, i) => ({ title, url: `https://news.example/${i}` }));

function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  return t;
}

/** Pretends to be every service at once. `answers` maps a part of the address to an answer. */
function internet(answers: Record<string, unknown>) {
  const calls: { url: string; method: string; body: string }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? "GET", body: String(init.body ?? "") });
    const hit = Object.entries(answers).find(([part]) => url.includes(part));
    if (!hit) return new Response("no", { status: 500 });
    return new Response(JSON.stringify(typeof hit[1] === "function" ? (hit[1] as (body: string) => unknown)(String(init.body)) : hit[1]));
  });
  return calls;
}
const chat = (content: string) => ({ choices: [{ message: { content } }] });
const weapon = (name: string) => JSON.stringify({ ok: true, name, base: name.toLowerCase(), atk: "throw", el: "none", mat: "metal", size: 2, wt: 2, n: 1, tags: ["heavy"], line: "Ha.", parts: ["ball 0 0 0 1 1 1 0 0 0 ffffff", "cone 0 1 0 .3 .3 .3 0 0 0 5fd3ff"] });

beforeEach(() => {
  vi.useFakeTimers();
  for (const key of ["ASSEMBLYAI_API_KEY", "FIRECRAWL_API_KEY", "SUPERMEMORY_API_KEY"]) vi.stubEnv(key, "test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("hot words", () => {
  it("believes the AI only when the word is in the headline and the attack is one", () => {
    const answer = "1 | Shark | shark bite\n2 | robots | robot punch\n3 | dragon | dragon punch\n3 | Storm | storms surge\n4 | horse | hello there\n1 | shark | shark slam\nnonsense";
    expect(readHot(answer, NEWS).map((h) => [h.word, h.attack, h.url])).toEqual([["shark", "shark bite", "https://news.example/0"], ["robot", "robot punch", "https://news.example/1"], ["storm", "storm surge", "https://news.example/2"]]);
  });
  it("leaves sad news alone", () => {
    expect(NEWS.every(cheerful)).toBe(true);
    for (const title of ["Three dead after storm", "Missile strikes city", "Shark attack victim named", "Whale washed ashore in Norfolk", "Stranded dolphins return to sea"]) expect(cheerful({ title, url: "https://a.b" }), title).toBe(false);
    expect(cheerful({ title: "Shark swims", url: "javascript:alert(1)" })).toBe(false);
  });
  it("pays once per fight, whoever is first", () => {
    expect(hotIn("shark bite", ["shark"], ["shark bite", "fire punch"])).toBe("shark");
    expect(hotIn("shark slam", ["shark"], ["shark bite", "shark slam"])).toBeNull();
    // The first one is still being made when the second one is said. It keeps the bonus.
    expect(hotIn("shark bite", ["shark"], ["shark bite", "shark slam"])).toBe("shark");
    expect(hotIn("sharknado", ["shark"], [])).toBeNull();
    expect(hotLeft([{ word: "shark", attack: "shark bite", headline: "", url: "" }], ["shark slam"])).toEqual([]);
  });
  it("makes the hit harder by a fixed amount", () => {
    const recipe = wordWeapon("shark bite"), plain = resolveHit(recipe, BOSSES.champion, []).amount;
    expect(resolveHit(recipe, BOSSES.champion, [], { hot: true }).amount / plain).toBeCloseTo(HOT.boss, 1);
    expect(duelHit(recipe, [], HOT.duel).amount).toBeGreaterThan(duelHit(recipe, []).amount);
  });
  it("reads the news, builds the weapons in advance and tells everybody", async () => {
    const t = world();
    const calls = internet({
      "firecrawl.dev": { data: { news: NEWS } },
      assemblyai: (body: string) => chat(body.includes("numbered news") ? "1 | shark | shark bite\n2 | robot | robot punch\n3 | storm | storm strike\n4 | horse | horse kick" : weapon("Thing")),
    });
    expect(await t.action(internal.hotWords.pick, {})).toEqual(["shark bite", "robot punch", "storm strike", "horse kick"]);
    expect((await t.query(api.hotWords.today)).map((h) => h.word)).toEqual(["shark", "robot", "storm", "horse"]);
    expect(JSON.parse(calls[0]!.body)).toMatchObject({ sources: ["news"], tbs: "qdr:d" });
    // Said in a fight, it is there at once and hits harder.
    const before = calls.length, runId = await t.mutation(api.runs.start, { me: ME, nickname: "Priya", boss: "rustalot" });
    expect(await t.action(api.forge.say, { runId, me: ME, shout: "robot punch", final: false })).toMatchObject({ status: "ready" });
    expect(calls).toHaveLength(before);
  });
  it("keeps the words of yesterday when the news does not answer, and tries again later", async () => {
    const t = world();
    await t.mutation(internal.hotWords.save, { words: [{ word: "shark", attack: "shark bite", headline: "", url: "" }] });
    const calls = internet({});
    expect(await t.action(internal.hotWords.pick, {})).toEqual([]);
    expect(await t.query(api.hotWords.today)).toHaveLength(1);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls.filter((c) => c.url.includes("firecrawl"))).toHaveLength(12);
  });
  it("counts in a match as well, for the first one who says it", async () => {
    const t = world();
    await t.mutation(internal.hotWords.save, { words: [{ word: "punch", attack: "fire punch", headline: "", url: "" }] });
    const { duelId } = (await t.mutation(api.duels.host, { me: ME, nickname: "Ana", outfit: FIRST_OUTFIT }))!;
    const { code } = (await t.run((ctx) => ctx.db.get("duels", duelId)))!;
    await t.mutation(api.duels.join, { me: OTHER, nickname: "Bo", outfit: FIRST_OUTFIT, code });
    vi.advanceTimersByTime(5000);
    await t.action(api.duelWords.say, { duelId, me: ME, shout: "fire punch", bot: false });
    await t.action(api.duelWords.say, { duelId, me: OTHER, shout: "ice punch", bot: false });
    expect((await t.query(api.duelWords.recent, { duelId, me: ME })).map((c) => c.worth?.hot ?? false)).toEqual([true, false]);
  });
});

describe("bosses remember", () => {
  it("finds the favorites in the notes", () => {
    const notes = [noteOf("Sir Rustalot", true, ["fire punch", "piano"], "a1"), noteOf("The Champion", false, ["laser", "fire punch"], "b2"), "The user won a fight."];
    expect(readTapes(notes)).toEqual({ fights: 2, favorites: ["fire punch", "piano", "laser"] });
    // Got up after a knockout: one fight, however often it was filed.
    expect(readTapes([noteOf("The Champion", false, ["laser"], "b2"), noteOf("The Champion", true, ["laser", "piano"], "b2")])).toEqual({ fights: 1, favorites: ["laser", "piano"] });
    // Notes from before the numbers.
    expect(readTapes(["user: I fought Sir Rustalot and won. My attacks: laser.", "user: I fought Sir Rustalot and lost. My attacks: laser."]).fights).toBe(2);
    expect(readTapes([])).toEqual({ fights: 0, favorites: [] });
    expect(tapesLine(readTapes(notes))).toBe("I watched 2 of your fights. Fire Punch? I trained for that.");
  });
  it("weakens what the boss has trained for", () => {
    const recipe = wordWeapon("cannon ball"), plain = resolveHit(recipe, BOSSES.champion, []).amount;
    const guarded = resolveHit(recipe, BOSSES.champion, [], { guarded: true });
    expect(guarded).toMatchObject({ verdict: "resist", because: null });
    expect(guarded.amount / plain).toBeCloseTo(GUARD, 1);
  });
  it("files a lost fight under a hash, and the next boss has studied it", async () => {
    const t = world(), notes: string[] = [];
    const calls = internet({
      "/document": (body: string) => (notes.push((JSON.parse(body) as { content: string }).content), { id: "x" }),
      "/search": () => ({ results: notes.map((chunk) => ({ chunk })) }),
    });
    const first = await t.mutation(api.runs.start, { me: ME, nickname: "Priya", boss: "rustalot" });
    expect(await t.action(api.tapes.study, { runId: first, me: ME })).toEqual({ fights: 0, favorites: [] });
    await t.action(api.forge.say, { runId: first, me: ME, shout: "fire punch", final: false });
    await t.mutation(api.runs.advance, { runId: first, me: ME, to: "lost" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(notes).toEqual([expect.stringMatching(/^user: I fought Sir Rustalot and lost\. My attacks: fire punch\. Tape [a-z0-9]+\.$/)]);

    const second = await t.mutation(api.runs.start, { me: ME, nickname: "Priya", boss: "rustalot" });
    expect(await t.action(api.tapes.study, { runId: second, me: ME })).toEqual({ fights: 1, favorites: ["fire punch"] });
    await t.action(api.forge.say, { runId: second, me: ME, shout: "fire punch", final: false });
    const [a, b] = await t.run((ctx) => ctx.db.query("shots").collect());
    expect(b!.damage).toBeLessThan(a!.damage);
    // Neither the name nor the key of the player leaves the server.
    expect(calls.some((c) => (c.url + c.body).includes(ME) || c.body.includes("Priya"))).toBe(false);
    // Nobody can look at the tapes of somebody else.
    expect(await t.action(api.tapes.study, { runId: second, me: OTHER })).toBeNull();
  });
  it("forgets on request", async () => {
    const t = world(), calls = internet({ "/ns/fighter_": {} });
    expect(await t.action(api.tapes.forget, { me: ME })).toBe(true);
    expect(calls).toMatchObject([{ method: "DELETE" }]);
  });
  it("forgets the fights in our own database too, and only those of this player", async () => {
    const t = world();
    internet({ "/ns/": { results: [] } });
    for (const me of [ME, ME, OTHER]) {
      const runId = await t.mutation(api.runs.start, { me, nickname: "Priya", boss: "rustalot" });
      await t.action(api.forge.say, { runId, me, shout: "fire punch", final: false });
    }
    await t.action(api.tapes.forget, { me: ME });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const left = await t.run(async (ctx) => ({ runs: await ctx.db.query("runs").collect(), shots: await ctx.db.query("shots").collect() }));
    expect(left.runs.map((r) => r.playerKey)).toEqual([OTHER]);
    expect(left.shots.map((s) => s.runId)).toEqual([left.runs[0]!._id]);
  });
  it("fights on when the memory is away or has no key", async () => {
    const t = world();
    internet({});
    const runId = await t.mutation(api.runs.start, { me: ME, nickname: "Priya", boss: "rustalot" });
    expect(await t.action(api.tapes.study, { runId, me: ME })).toBeNull();
    vi.stubEnv("SUPERMEMORY_API_KEY", "");
    expect(await t.action(api.tapes.study, { runId, me: ME })).toBeNull();
    // Our own rows go either way.
    expect(await t.action(api.tapes.forget, { me: ME })).toBe(true);
  });
});

describe("reports", () => {
  it("notices when Sentry refuses, without picking the hot words twice", async () => {
    const t = world();
    vi.stubEnv("SENTRY_DSN", "https://abc@sentry.example/42");
    vi.stubEnv("SENTRY_ENVIRONMENT", "production");
    const plan = "1 | shark | shark bite\n2 | robot | robot punch\n3 | storm | storm surge";
    let searches = 0;
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      if (url.includes("sentry")) return new Response("over quota", { status: 429 });
      if (url.includes("firecrawl")) return searches++, new Response(JSON.stringify({ success: true, data: { news: NEWS } }));
      const asked = String(init.body);
      return new Response(JSON.stringify(chat(asked.includes("numbered news") ? plan : weapon("Thing"))));
    });
    expect(await t.action(internal.hotWords.pick, {})).toHaveLength(3);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.run((ctx) => ctx.db.query("hotWords").collect())).toHaveLength(1);
    expect(searches).toBe(4);
  });
  it("sends our own error text to Sentry in the background, and nothing without a key", async () => {
    const t = world(), calls = internet({ "sentry.example": {} });
    await t.action(internal.reports.send, { part: "forge", message: "Error: 500" });
    expect(calls).toHaveLength(0);
    vi.stubEnv("SENTRY_DSN", "https://abc@sentry.example/42");
    await t.action(internal.reports.send, { part: "forge", message: "Error: 500" });
    expect(calls[0]!.url).toBe("https://sentry.example/api/42/envelope/?sentry_version=7&sentry_key=abc");
    expect(calls[0]!.body).toContain('"forge failed"');
  });
});
