import presenceTest from "@convex-dev/presence/test";
import limiterTest from "@convex-dev/rate-limiter/test";
import workflowTest from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { wordWeapon } from "../shared/wordWeapon";

const modules = import.meta.glob("../convex/**/*.ts");
const ME = "player-key-0123456789abcdef";
const OTHER = "other-key-0123456789abcdefg";

function world() {
  const t = convexTest(schema, modules);
  limiterTest.register(t);
  workflowTest.register(t);
  presenceTest.register(t);
  return t;
}
type World = ReturnType<typeof world>;
const begin = (t: World, me = ME, mode: "trial" | "full" = "full") => t.mutation(api.runs.start, { me, nickname: "Priya", mode });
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
    const second = await t.mutation(api.runs.start, { me: OTHER, nickname: "Sam", mode: "trial" });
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

describe("interviews", () => {
  it("needs a knockout from the fight log first", async () => {
    const t = world();
    const run = await begin(t);
    await say(t, run, "frozen trout");
    await expect(t.mutation(api.interviews.request, { runId: run, me: ME, bossId: "rustalot" })).rejects.toThrow("still standing");
  });

  it("writes, settles without a voice, and happens once per boss", async () => {
    vi.stubEnv("ASSEMBLYAI_API_KEY", "");
    vi.useFakeTimers();
    const t = world();
    const run = await begin(t);
    await say(t, run, "frozen trout");
    await say(t, run, "throw a grand piano", true);
    const id = await t.mutation(api.interviews.request, { runId: run, me: ME, bossId: "rustalot" });
    expect(await t.mutation(api.interviews.request, { runId: run, me: ME, bossId: "rustalot" })).toBe(id);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const done = await t.query(api.interviews.watch, { interviewId: id });
    expect(done).toMatchObject({ stage: "puppet", writer: "template" });
    expect(done!.lines.join(" ")).toContain("Grand Piano");
  });
});

describe("the crowd", () => {
  it("lets friends throw words, bounces spent ones and credits whoever yelled", async () => {
    const t = world();
    const code = await t.mutation(api.crowd.open, { me: ME, nickname: "Priya" });
    const run = await begin(t);
    await say(t, run, "frozen trout");
    const yell = (text: string) => t.mutation(api.crowd.shout, { code, me: OTHER, nickname: "Sam", text });
    expect(await yell("frozen trout")).toBe("spent");
    expect(await yell("sock cannon")).toBe("thrown");
    expect(await yell("wet sock")).toBe("refused");
    const shoutId = (await t.query(api.crowd.incoming, { me: ME }))!.shouts[0]!.id;
    gateway(() => SOCK);
    expect(await t.action(api.forge.say, { runId: run, me: ME, shout: "sock cannon", final: false, shoutId })).toMatchObject({ inventor: "Sam", worldFirst: true });
    const view = await t.query(api.crowd.view, { code });
    expect(view!.events[0]).toMatchObject({ kind: "caught", by: "Sam", text: "Sock Cannon" });
    expect(JSON.stringify(view)).not.toContain(ME);
  });
});

describe("the wall", () => {
  it("counts one vote per player and hides what three players flag", async () => {
    const t = world();
    const run = await begin(t);
    const interviewId = await t.run((ctx) =>
      ctx.db.insert("interviews", { runId: run, bossId: "soup", nickname: "P", stage: "puppet", lines: ["Blorp"], mentioned: ["Baguette"], writer: "ai", listed: true, votes: 0, flags: 0 }),
    );
    const vote = (me: string, kind: "angry" | "flag") => t.mutation(api.wall.vote, { interviewId, me, kind });
    await vote(ME, "angry");
    await vote(OTHER, "angry");
    await vote(ME, "angry");
    expect((await t.query(api.wall.list, { sort: "angriest" }))[0]!.votes).toBe(1);
    for (const me of [ME, OTHER, "third-key-0123456789abcdefgh"]) await vote(me, "flag");
    expect(await t.query(api.wall.list, { sort: "newest" })).toEqual([]);
  });
});
