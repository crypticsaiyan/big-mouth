import limiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { BOSSES } from "../shared/bosses";
import { REAL_MATCH } from "../shared/requests";

/** Fights that run in the browser and tell the server about it afterwards. */
const ME = "player-key-0123456789abcdef", OTHER = "other-key-0123456789abcdefg";
function world() {
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  limiterTest.register(t);
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response("{}"));
  vi.stubGlobal("fetch", fetch);
  return { t, fetch };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("ASSEMBLYAI_API_KEY", "");
  vi.stubEnv("SUPERMEMORY_API_KEY", "test");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
const key = (said: string, final = false) => ({ said, final });

describe("the words of a boss fight in one message", () => {
  const begin = (t: ReturnType<typeof world>["t"]) => t.mutation(api.runs.start, { me: ME, nickname: "Priya", boss: "rustalot" });
  const STRONG = ["water cannon", "lightning strike", "thunder punch", "acid spray"];

  it("count like words that came one by one", async () => {
    const { t } = world(), one = await begin(t), all = await begin(t);
    for (const word of [...STRONG, "throw a wet sock", "wet sock"]) await t.action(api.forge.say, { runId: one, me: ME, shout: word, final: false });
    await t.mutation(api.runs.report, { runId: all, me: ME, words: [...STRONG, "throw a wet sock", "wet sock"].map((w) => key(w)) });
    const [a, b] = await t.run((ctx) => ctx.db.query("runs").collect());
    expect(b!.log).toHaveLength(5);
    expect(b!.damage).toBe(a!.damage);
    expect(b!.usedKeys).toEqual(a!.usedKeys);
  });

  it("win only if they can explain it, once", async () => {
    const { t } = world(), run = await begin(t), read = async () => (await t.run((ctx) => ctx.db.get("runs", run)))!;
    await t.mutation(api.runs.report, { runId: run, me: ME, words: [key("rocket launcher", true)], to: "won" });
    expect((await read()).state).toBe("live");
    await t.mutation(api.runs.report, { runId: run, me: ME, words: STRONG.map((w) => key(w)) });
    expect((await read()).damage).toBeGreaterThan(BOSSES.rustalot.hp * 0.2);
    await t.mutation(api.runs.report, { runId: run, me: ME, words: [key("frozen trout", true)] });
    await t.mutation(api.runs.report, { runId: run, me: ME, words: [], to: "won" });
    expect((await read()).state).toBe("won");
    await t.mutation(api.runs.report, { runId: run, me: ME, words: [key("fireball", true)], to: "lost" });
    expect((await read()).state).toBe("won");
    expect((await t.query(api.armory.showcase)).knockouts).toBe(1);
    await expect(t.mutation(api.runs.report, { runId: run, me: OTHER, words: [] })).rejects.toThrow("not your run");
  });
});

describe("a match against bots", () => {
  const words = ["fireball", "uppercut", "pistol", "katana"].map((said) => ({ said, hurts: true }));
  const vote = async (t: ReturnType<typeof world>["t"]) => (await t.run((ctx) => ctx.db.query("regulars").collect())).length;

  it("counts as a game, goes on tape and lets a real player vote", async () => {
    const { t, fetch } = world(), id = await t.mutation(api.practice.begin, { me: ME });
    vi.setSystemTime(Date.now() + REAL_MATCH.ms + 1000);
    await t.mutation(api.practice.done, { me: ME, id, won: true, words: [...words, { said: "my email is a@b.c", hurts: true }], knockouts: 99 });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await vote(t)).toBe(1);
    expect(await t.query(api.armory.showcase)).toMatchObject({ games: 1, knockouts: 5 });
    const notes = fetch.mock.calls.map(([, init]) => String(init?.body));
    expect(notes.join()).toContain("fireball, uppercut, pistol, katana.");
    expect(notes.join()).not.toContain("email");
    // Told twice, or by somebody else.
    await t.mutation(api.practice.done, { me: ME, id, won: true, words, knockouts: 1 });
    expect((await t.query(api.armory.showcase)).knockouts).toBe(5);
  });

  it("knows an attack by all of its words, not only by the thing that flies", async () => {
    const { t } = world(), id = await t.mutation(api.practice.begin, { me: ME });
    vi.setSystemTime(Date.now() + REAL_MATCH.ms + 1000);
    await t.mutation(api.practice.done, { me: ME, id, won: true, words: [...words.slice(1), { said: "throw a baguette", hurts: true }], knockouts: 1 });
    expect(await vote(t)).toBe(1);
  });

  it("is no real match if it was too short, had no words, or was somebody else's", async () => {
    const { t } = world();
    const quick = await t.mutation(api.practice.begin, { me: ME });
    await t.mutation(api.practice.done, { me: ME, id: quick, won: true, words, knockouts: 1 });
    const silent = await t.mutation(api.practice.begin, { me: ME }), other = await t.mutation(api.practice.begin, { me: ME });
    vi.setSystemTime(Date.now() + REAL_MATCH.ms + 1000);
    await t.mutation(api.practice.done, { me: ME, id: silent, won: true, words: [...words.slice(1), words[1]!, { said: "xqzt vbn", hurts: true }], knockouts: 1 });
    await t.mutation(api.practice.done, { me: OTHER, id: other, won: true, words, knockouts: 1 });
    expect(await vote(t)).toBe(0);
    vi.setSystemTime(Date.now() + 25 * 60 * 60 * 1000);
    await t.mutation(internal.sweep.fights, {});
    expect(await t.run((ctx) => ctx.db.query("practices").collect())).toEqual([]);
  });
});

describe("words for a fight in the browser", () => {
  it("come from the shelf without the AI, or from the AI with its limits", async () => {
    const { t } = world();
    expect(await t.query(api.forge.known, { said: "a fireball!" })).toMatchObject({ source: "starter" });
    for (const said of ["throw a rusty teapot", "shit cannon", "x", "quarterly tax banana meeting"]) expect(await t.query(api.forge.known, { said })).toBeNull();
    const ask = (said: string, me = ME) => t.action(api.forge.imagine, { me, said, nickname: "Priya" });
    expect(await ask("throw a rusty teapot")).toMatchObject({ source: "word" });
    expect(await ask("shit cannon")).toBe("refused");
    expect(await ask("quarterly tax banana meeting")).toBe("nonsense");
    await expect(ask("throw a rusty teapot", "short")).rejects.toThrow("Bad player key");
  });
});

it("hands out a detour only with a key, and only so often", async () => {
  const { t, fetch } = world(), relay = { urls: ["turn:turn.example:3478"], username: "u", credential: "c" };
  const ask = () => t.action(api.turn.servers, { me: ME });
  expect(await ask()).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
  vi.stubEnv("TURN_KEY_ID", "id");
  vi.stubEnv("TURN_KEY_API_TOKEN", "secret");
  fetch.mockImplementation(async () => new Response(JSON.stringify({ iceServers: [{ urls: ["stun:stun.example"] }, relay] }), { status: 201 }));
  expect(await ask()).toEqual([relay]);
  for (let i = 0; i < 12; i++) await ask();
  expect(await ask()).toEqual([]);
  vi.setSystemTime(Date.now() + 60_000);
  fetch.mockImplementation(async () => new Response("no", { status: 500 }));
  expect(await ask()).toEqual([]);
});
