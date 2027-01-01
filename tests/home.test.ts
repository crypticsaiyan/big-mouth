import { getFunctionName } from "convex/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { STARTER_BY_KEY } from "../shared/armoryStarter";
import { FULL, GONE_MS, LAST_WORD_MS, READY_MS } from "../shared/duel";
import { itemOf } from "../shared/items";
import { MANA, manaCost } from "../shared/mana";
import { FIRST_OUTFIT } from "../shared/outfit";
import { RUMBLE } from "../shared/rumble";
import { wordWeapon } from "../shared/wordWeapon";
import { DuelLine } from "../src/net/duelLine";

const { convex } = vi.hoisted(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
  return { convex: { action: vi.fn(), mutation: vi.fn(), query: vi.fn(), watchQuery: vi.fn() } };
});
vi.mock("../src/net/backend", async (load) => ({ ...(await load<object>()), me: "player-key-0123456789", convex }));
vi.mock("../src/net/closet", () => ({ shownOutfit: () => FIRST_OUTFIT }));
vi.mock("../src/net/watchdog", () => ({ timeShout: vi.fn() }));
vi.hoisted(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} }));

const asked = (kind: "query" | "mutation" | "action") => convex[kind].mock.calls.map(([ref]) => getFunctionName(ref));
/** The dearest weapon that is not one of the big ones. */
const PLAIN = [...STARTER_BY_KEY.values()].filter((r) => manaCost(r) < MANA.big && !r.boost).sort((a, b) => manaCost(b) - manaCost(a))[0]!;
let waiting: object | null = null, free = true;
beforeEach(() => {
  vi.useFakeTimers();
  free = true;
  convex.query.mockImplementation(async (ref) => (getFunctionName(ref) === "hotWords:today" ? [] : null));
  convex.mutation.mockImplementation(async (ref) => ({ "practice:begin": "row", "duels:withdraw": free, "duels:beat": Date.now() })[getFunctionName(ref)] ?? { duelId: "server-duel", code: "HELLO" });
  convex.action.mockImplementation(async (_, { said }) => ({ recipe: wordWeapon(said), source: "forged", inventor: "Ana", worldFirst: true }));
  convex.watchQuery.mockImplementation((ref) => ({ onUpdate: (call: () => void) => ((t) => () => clearTimeout(t))(setTimeout(call, 1)), localQueryResult: () => ({ "duels:watch": waiting, "duels:seat": 0 })[getFunctionName(ref)] ?? [] }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
async function practice(kind: "bot" | "train" = "bot") {
  const line = (await DuelLine.open(kind, "Ana", "", null))!;
  void line.invite("normal", kind === "train");
  await pass(READY_MS + 100);
  return line;
}
const newest = (line: DuelLine) => line.words.at(-1)!;
async function beatBot(line: DuelLine) {
  for (let i = 0; line.score!.state === "live"; i++) {
    expect(i).toBeLessThan(400);
    await pass(400);
    await line.punch(i % 3, 1, 0);
  }
}

it("plays a whole match against a bot without the server", async () => {
  const line = await practice();
  expect(line.score).toMatchObject({ state: "live", bot: true, seat: 0, round: 1 });
  expect(line.score!.players[0]!.nickname).toBe("Ana");
  expect(await line.say("fireball", 0, 1, [0, 0])).toEqual({ status: "said" });
  expect(await line.say("fireball", 0, 1, [0, 0])).toMatchObject({ status: "repeat", mine: true });
  await pass(1500);
  await line.land(newest(line).id, 1, 1, [0, 0]);
  expect(line.score!.players[1]!.hp).toBeLessThan(FULL);
  for (const [i, word] of ["uppercut", "roundhouse kick", "pistol", "spin kick", "axe"].entries()) {
    await pass(9000);
    expect(await line.say(word, 0, 1, [i, 0])).toEqual({ status: "said" });
  }
  const axe = newest(line);
  expect(itemOf(axe.recipe!, axe.worth!.amount)).toBeTruthy();
  expect(await line.take(axe.id, 0)).toBe(true);
  await beatBot(line);
  expect(line.score).toMatchObject({ state: "final", winner: 0 });
  await pass(LAST_WORD_MS + 100);
  expect(line.score).toMatchObject({ state: "over", winner: 0, walkover: false });
  expect(asked("mutation")).toEqual(["practice:begin", "practice:done"]);
  expect(convex.mutation.mock.calls[1]![1]).toMatchObject({ id: "row", won: true, words: expect.arrayContaining([{ said: "fireball", hurts: true }]) });
  expect(asked("action")).toEqual([]);
  // The same two again.
  const again = (await DuelLine.open("again", "Ana", "", line.duelId))!;
  void again.invite("easy");
  await pass(READY_MS + 100);
  expect(again.score).toMatchObject({ state: "live", round: 1, usedKeys: [] });
  expect(await again.say("headbutt", 0, 1, [0, 0])).toEqual({ status: "said" });
  await beatBot(again);
  await pass(LAST_WORD_MS + 100);
  expect(convex.mutation.mock.calls.at(-1)![1]).toMatchObject({ won: true, words: [{ said: "headbutt", hurts: true }] });
  // Nothing is left of the match before.
  expect(await DuelLine.resume(line.duelId, "Ana")).toBeNull();
  again.close();
});

it("asks the server for a word that nobody here knows, once", async () => {
  const line = await practice();
  const said = line.say("throw a rusty teapot", 0, 1, [0, 0]);
  await pass(50);
  expect(await said).toEqual({ status: "said" });
  expect(newest(line)).toMatchObject({ state: "ready", source: "forged", inventor: "Ana" });
  convex.query.mockRejectedValue(new Error("offline"));
  const lost = line.say("throw a wet sock", 0, 1, [0, 0]);
  await pass(50);
  expect(await lost).toEqual({ status: "said" });
  expect(newest(line).source).toBe("word");
  convex.query.mockImplementation(async () => null);
  convex.action.mockResolvedValue("nonsense");
  const silly = line.say("quarterly tax banana meeting", 0, 1, [0, 0]);
  await pass(50);
  expect((await silly).status).toBe("nonsense");
  expect(asked("action")).toHaveLength(2);
  line.close();
});

it("trains with everything for free and tells nobody", async () => {
  const line = await practice("train");
  for (let i = 0; i < 3; i++) expect(await line.say("fireball", 0, 1, [0, 0])).toEqual({ status: "said" });
  expect(convex.mutation).not.toHaveBeenCalled();
  line.close();
});

it("ends when the page falls asleep for good, and goes on after a reload", async () => {
  const line = await practice(), id = line.duelId;
  await line.say("uppercut", 0, 1, [0, 0]);
  DuelLine.away(id);
  line.close(false);
  vi.resetModules();
  const page = await import("../src/net/duelLine");
  const back = (await page.DuelLine.resume(id, "Ana"))!;
  await pass(100);
  expect(back.score).toMatchObject({ state: "live", bot: true });
  expect(back.words.map((w) => w.key)).toEqual(["uppercut"]);
  back.close(false);
  await pass(GONE_MS + 100);
  const late = (await page.DuelLine.resume(id, "Ana"))!;
  await pass(100);
  expect(late.score).toMatchObject({ state: "over", winner: 1 });
  late.close();
});

it("moves into the browser when a bot steps in for a stranger, but not if somebody came", async () => {
  waiting = { state: "waiting", open: true, rumble: false, asks: -1, code: "HELLO", fillAt: null, bot: false, players: [{ level: null }] };
  const line = (await DuelLine.open("find", "Ana", "", null))!, moved = (line.onMoved = vi.fn()), lost = (line.onLost = vi.fn());
  await pass(100);
  free = false;
  await line.invite("easy");
  expect(line.duelId).toBe("server-duel");
  free = true;
  await line.invite("easy");
  await pass(READY_MS);
  expect(line.duelId).toMatch(/^home-/);
  expect(line.score).toMatchObject({ state: "live", bot: true });
  expect(moved).toHaveBeenCalledOnce();
  expect(lost).not.toHaveBeenCalled();
  line.close();
});

it("plays a rumble at home if five bots would come, at the moment the lobby promised", async () => {
  const fillAt = Date.now() + RUMBLE.waitMs;
  waiting = { state: "waiting", open: false, rumble: true, asks: -1, code: "HELLO", fillAt, bot: false, players: [{ level: null }] };
  const line = (await DuelLine.open("rumble", "Ana", "", null))!;
  await pass(RUMBLE.waitMs - 10);
  expect(line.duelId).toBe("server-duel");
  await pass(400);
  expect(line.duelId).toMatch(/^home-/);
  expect(line.score).toMatchObject({ state: "live", keeper: 0 });
  expect(line.score!.players.map((p) => p.level === null)).toEqual([true, false, false, false, false, false]);
  await pass(READY_MS);
  expect(await line.say("fireball", 3, 0, [0, 0])).toEqual({ status: "said" });
  await pass(1500);
  await line.land(newest(line).id, 0, 1, [0, 0]);
  expect(line.score!.players[0]!.hp).toBeLessThan(FULL);
  await line.resign();
  expect(line.score).toMatchObject({ state: "over" });
  line.close();
});

it("does not start a match that was cancelled while it moved into the browser", async () => {
  waiting = { state: "waiting", open: true, rumble: false, asks: -1, code: "HELLO", fillAt: null, bot: false, players: [{ level: null }] };
  const line = (await DuelLine.open("find", "Ana", "", null))!, moved = (line.onMoved = vi.fn());
  await pass(100);
  convex.query.mockImplementation(() => new Promise(() => {}));
  const invited = line.invite("easy");
  await pass(300);
  line.close();
  await pass(READY_MS);
  await invited;
  expect(moved).not.toHaveBeenCalled();
  expect(line.duelId).toBe("server-duel");
  convex.mutation.mockClear();
  await pass(20_000);
  expect(convex.mutation).not.toHaveBeenCalled();
});

it("does not trust a wrong clock with the end of the waiting time", async () => {
  const ahead = 30_000, fillAt = Date.now() - ahead + RUMBLE.waitMs;
  waiting = { state: "waiting", open: false, rumble: true, asks: -1, code: "HELLO", fillAt, bot: false, players: [{ level: null }] };
  const answer = convex.mutation.getMockImplementation()!;
  convex.mutation.mockImplementation((ref, args) => (getFunctionName(ref) === "duels:beat" ? Promise.resolve(Date.now() - ahead) : answer(ref, args)));
  const line = (await DuelLine.open("rumble", "Ana", "", null))!;
  await pass(RUMBLE.waitMs - 100);
  expect(asked("mutation")).not.toContain("duels:withdraw");
  await pass(600);
  expect(line.duelId).toMatch(/^home-/);
  line.close();
});

it("keeps the result and a word that the AI still looks at when the page loads again", async () => {
  const line = await practice(), id = line.duelId;
  convex.action.mockImplementation(() => new Promise(() => {}));
  void line.say("throw a soggy carpet", 0, 1, [0, 0]);
  await pass(50);
  DuelLine.away(id);
  line.close(false);
  vi.resetModules();
  convex.action.mockImplementation(async () => ({ recipe: PLAIN, source: "forged", inventor: "Ana", worldFirst: true }));
  const { DuelLine: Next } = await import("../src/net/duelLine");
  const back = (await Next.resume(id, "Ana"))!;
  await pass(100);
  expect(newest(back)).toMatchObject({ state: "ready", source: "forged" });
  await back.resign();
  await pass(100);
  Next.away(id, false);
  back.close(false);
  vi.resetModules();
  const last = (await (await import("../src/net/duelLine")).DuelLine.resume(id, "Ana"))!;
  await pass(100);
  expect(last.score).toMatchObject({ state: "over", winner: 1 });
  last.close();
});

it("asks the full price for a weapon that only the armory of the server knows", async () => {
  const line = await practice();
  await line.say("katana", 0, 1, [0, 0]);
  await line.say("jab", 0, 1, [0, 0]);
  await pass(3000);
  const { left } = line.score!.players[0]!.mana;
  expect(left).toBeLessThan(manaCost(PLAIN));
  convex.query.mockImplementation(async (ref) => (getFunctionName(ref) === "forge:known" ? { recipe: PLAIN, source: "armory", inventor: "Bo" } : null));
  const said = line.say("throw a mouldy sofa", 0, 1, [0, 0]);
  await pass(50);
  expect(await said).toMatchObject({ status: "dry", need: manaCost(PLAIN) });
  line.close();
});
