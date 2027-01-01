import { expect, it, vi } from "vitest";
import { duelHit } from "../shared/duel";
import { wordWeapon } from "../shared/wordWeapon";
import { Brawl } from "../src/engine/duel/brawl";
import { Duel } from "../src/engine/duel/duel";
import type { Fighter } from "../src/engine/duel/fighter";
import type { Word } from "../src/engine/duel/types";

vi.mock("three/examples/jsm/loaders/TTFLoader.js", () => ({}));

const word = (shout: string, extra: Partial<Word> = {}): Word => {
  const recipe = wordWeapon(shout);
  return { id: shout, shout, key: shout, seat: 0, round: 2, state: "ready", answer: null, final: false, recipe, worth: duelHit(recipe, []), landed: 0, spot: null, holder: null, used: 0, readyAt: null, outcome: null, goesAt: null, clash: false, target: null, fates: null, source: "word", inventor: "", worldFirst: false, ...extra };
};

/** Just the incoming news, without constructing the stage or rendering frames. */
function reconnect() {
  const queue: Word[] = [], soar = vi.fn(), lastCall = vi.fn();
  const score = { state: "live", since: 1000, seat: 0, round: 2, players: [{ hp: 80 }, { hp: 70 }] };
  const duel: Duel = Object.assign(Object.create(Duel.prototype), {
    score, known: new Map(), order: [], startingKeys: new Set(["uppercut", "katana", "meteor strike", "dragon wings"]), line: { now: () => 2000 },
    of: () => ({ queue }), announce: vi.fn(), tell: vi.fn(), lastCall, brawl: { soar, owing: false }, bots: new Map(),
    s: { hud: { set: vi.fn(), get: () => ({ phase: "intro" }) } }, pending: 0, me: { seat: 0 }, rival: { seat: 1, act: null }, all: [],
  });
  return { duel, queue, soar, lastCall, score };
}

it("restores a countdown and usable items without replaying old hits", () => {
  const { duel, queue } = reconnect();
  duel.words([word("uppercut"), word("katana"), word("meteor strike", { goesAt: 4000 })]);
  expect(queue.map((w) => w.shout)).toEqual(["katana", "meteor strike"]);
});

it("does not replay a previous round when the first subscription is late", () => {
  const { duel, queue } = reconnect();
  duel.words([word("uppercut", { round: 1 }), word("fireball", { round: 1 })]);
  expect(queue).toEqual([]);
});

it("keeps the remaining dives on a reload without granting another boost", () => {
  const { duel, queue, soar } = reconnect();
  const wings = word("dragon wings", { outcome: "taken", used: 2, holder: 0 });
  duel.words([wings]);
  expect(queue).toEqual([]);
  expect(soar).toHaveBeenCalledWith(wings);
});

it("enters the final word when that is the first score after reload", () => {
  const { duel, score, lastCall } = reconnect();
  Object.assign(score, { state: "final", winner: 0 });
  duel.sync(score as never);
  duel.sync(score as never);
  expect(lastCall).toHaveBeenCalledOnce();
});

it("resumes a pair of wings with one dive left", () => {
  const wings = word("dragon wings", { outcome: "taken", used: 2, holder: 0 });
  const dives = new Map<string, number>();
  const brawl = Object.assign(Object.create(Brawl.prototype), { words: new Map(), dives }) as Brawl;
  brawl.soar(wings);
  expect(dives.get(wings.id)).toBe(1);
});

it("stops sending the previous round's last punch", () => {
  const me = {} as Fighter;
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    outs: new Map([[me, { deed: { seq: 44 }, next: [] }]]), seen: new Set(), owed: new Map(), ahead: new Set(), dives: new Map(), hands: new Map(), blows: { clear() {} }, things: { clear() {} }, s: { hud: { set() {} } },
  }) as Brawl;
  brawl.clear();
  expect(brawl.deedOf(me)).toBeNull();
});

vi.mock("../src/engine/duel/struggle", () => ({ Clash: class { update() { return false; } } }));

it("continues pushing from the latest total after a reload mid-clash", () => {
  const { duel, score } = reconnect();
  const push = vi.fn(), fighter = (seat: number) => ({ seat, loudness: 0, setPose() {} });
  Object.assign(score, { struggle: { at: 1000, sides: [{ name: "A" }, { name: "B" }], start: 0, force: [17, 14] } });
  Object.assign(duel, { live: true, me: fighter(0), rival: fighter(1), owns: () => false, line: { push } });
  Reflect.get(duel, "struggle").call(duel, 0.01, 3000);
  expect(push).toHaveBeenCalledWith(17, 0);
});

it("does not repeat a long finished punch to a new observer", () => {
  const me = {} as Fighter;
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    outs: new Map([[me, { deed: { seq: 1 }, next: [] }]]), seen: new Set(), line: { now: () => 5000 }, bout: {}, hands: new Map(), owed: new Map(), ends: [],
    blows: { update() {} }, things: { all: new Map(), update() {} }, show() {}, s: { stage: { camera: {} } },
  }) as Brawl;
  brawl.update(0.02, 5);
  expect(brawl.deedOf(me)).toBeNull();
});

it("leaves a weapon on the ground while the local fighter is frozen", () => {
  const me = { runner: {} }, give = vi.fn();
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    bout: { me, live: (fighter: unknown) => fighter !== me }, ahead: new Set(),
    line: { take: async () => false }, things: { near: () => ({ id: "sword" }), give },
  }) as Brawl;
  brawl.swap();
  expect(give).not.toHaveBeenCalled();
});

it("distinguishes a late history snapshot from a fresh word in the same round", () => {
  const { duel, queue } = reconnect();
  Object.assign(duel, { startingKeys: new Set(["uppercut"]) });
  duel.words([word("uppercut"), word("fireball")]);
  expect(queue.map((w) => w.shout)).toEqual(["fireball"]);
});
