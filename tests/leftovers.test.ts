import { expect, it, vi } from "vitest";

vi.mock("three/examples/jsm/loaders/TTFLoader.js", () => ({}));

const { Brawl } = await import("../src/engine/duel/brawl");
const { Duel } = await import("../src/engine/duel/duel");

const meet = (kind: string) => {
  const slip = vi.fn(async () => {}), end = vi.fn();
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    s: { particles: { impact() {}, burst() {}, ring() {} }, sound: { tink() {}, hit() {} }, popups: { add() {} }, stage: { camera: {} }, freeze() {}, cam: { shake() {} } },
    things: { all: new Map() }, bout: { count() {}, owns: () => true, close: () => true }, line: { slip, now: () => 0 }, owed: new Map(), seen: new Set(), outs: new Map(), seq: 0,
  });
  const at = { clone: () => ({ setY: () => at }), y: 0 };
  brawl.parried({ seat: 0, hero: { rig: { play() {} } }, runner: { knock() {} } }, { seat: 1, boosts: { has: () => true, end }, runner: {}, parried() {}, hero: { rig: { play() {} } } }, { kind, use: 4, seq: 1 }, "gun", at, kind !== "shot", true);
  return { slip, end };
};

it("tells the server when a bullet uses up a mirror", () => {
  const { slip, end } = meet("shot");
  expect(end).toHaveBeenCalledWith("mirror");
  expect(slip).toHaveBeenCalledWith("gun", 1, "parry", 4, [0, 0]);
});

it("leaves the mirror up against a bare hand, like the server does", () => {
  expect(meet("punch").end).not.toHaveBeenCalled();
});

it("keeps the dives that are left after a reload, even when the first one was dodged", () => {
  const soar = vi.fn(), wings = { id: "w", key: "wings", by: 0, shout: "dragon wings", state: "ready", final: false, recipe: { boost: "fly" }, outcome: "dodge", holder: 0, used: 1, round: 1, goesAt: null, worth: null };
  const duel = Object.assign(Object.create(Duel.prototype), {
    score: { round: 1 }, known: new Map(), order: [], startingKeys: new Set(["wings"]), line: { now: () => 5 }, of: () => ({ queue: [] }), tell() {}, brawl: { soar }, me: { seat: 0 },
  });
  duel.words([wings]);
  expect(soar).toHaveBeenCalledWith(wings);
});

it("sends every bullet of the fastest gun without falling behind", () => {
  let now = 1000;
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    line: { now: () => now }, bout: { renumber() {} }, seen: new Set(), outs: new Map(), seq: 0, hands: new Map(), owed: new Map(), ends: [], blows: { update() {} }, things: { all: new Map(), update() {} }, show() {}, s: { stage: { camera: {} } },
  });
  const me = {}, sent = new Set<number>();
  let shots = 0;
  for (; now < 4000; now += 1000 / 60) {
    if (shots < 36 && now >= 1000 + shots * 65) brawl.send(me, { kind: "shot", seq: Math.floor(now), use: ++shots });
    brawl.update(1 / 60, 0);
    if (brawl.deedOf(me)) sent.add(brawl.deedOf(me).use);
    if (shots === 36 && sent.size === 36) break;
  }
  expect(sent.size).toBe(36);
  expect(now).toBeLessThan(1000 + 36 * 65 + 250);
});

it("shows the attacker what a punch did once the server has counted it", () => {
  const bo = {}, eve = {};
  const brawl = Object.assign(Object.create(Brawl.prototype), { line: { now: () => 2000 }, jabs: [{ amount: 2, at: 100, who: bo }, { amount: 2, at: 1900, who: bo }, { amount: 9, at: 1950, who: eve }, { amount: 5, at: 1990, who: bo }] });
  expect(brawl.counted(20, bo)).toBe(0);
  expect(brawl.counted(2, bo)).toBe(2);
  expect(brawl.counted(2, bo)).toBe(0);
  expect(brawl.counted(9, bo)).toBe(0);
  expect(brawl.counted(5, bo)).toBe(5);
  expect(brawl.counted(9, eve)).toBe(9);
});
