import { expect, it, vi } from "vitest";
import { Duel } from "../src/engine/duel/duel";
import type { Reply } from "../src/engine/duel/types";

vi.mock("three/examples/jsm/loaders/TTFLoader.js", () => ({}));

/** Only what saying a word needs, without a stage. */
function speaker(reply: Reply) {
  const banner = vi.fn(), me = {
    forging: null as { shout: string; word: unknown } | null,
    open(shout: string) {
      me.forging = { shout, word: null };
    },
    hush: vi.fn(() => (me.forging = null)),
  };
  const duel: Duel = Object.assign(Object.create(Duel.prototype), {
    me, score: { round: 1 }, brawl: { spot: () => [0, 0] },
    line: { say: () => new Promise<Reply>((done) => setTimeout(() => done(reply), 0)) },
    s: { hud: { set: vi.fn() }, sound: { buzz: vi.fn() }, banner },
  });
  return { duel, me, banner };
}

it("keeps a word the server already took when its slow reply gives up", async () => {
  vi.useFakeTimers();
  const { duel, me, banner } = speaker({ status: "offline" });
  const said = Reflect.get(duel, "utter").call(duel, me, "black hole") as Promise<void>;
  // The row of the word arrives while the AI still builds it.
  me.forging!.word = { id: "w1", state: "forging" };
  await vi.advanceTimersByTimeAsync(5000);
  expect(me.hush).not.toHaveBeenCalled();
  expect(banner).not.toHaveBeenCalled();
  // A forge that never ends does not shut the mouth for good.
  await vi.advanceTimersByTimeAsync(5000);
  await said;
  expect(me.hush).toHaveBeenCalled();
  vi.useRealTimers();
});

it("still asks to say it again when the server never heard it", async () => {
  const { duel, me, banner } = speaker({ status: "offline" });
  await (Reflect.get(duel, "utter").call(duel, me, "black hole") as Promise<void>);
  expect(me.hush).toHaveBeenCalled();
  expect(banner).toHaveBeenCalledWith("The line is bad", "Say it again", expect.anything());
});

/** Two fighters and a struggle that seat 0 won, without a stage. */
function pushers(live: boolean) {
  const body = (seat: number) => ({ seat, name: `P${seat}`, hero: { skin: [], rig: { play: vi.fn() } }, runner: { at: { x: 0, y: 0, z: 0 }, knock: vi.fn(), stun: 0 } });
  const banner = vi.fn(), me = body(0), rival = body(1);
  const duel: Duel = Object.assign(Object.create(Duel.prototype), {
    me, rival, live, bot: null, known: new Map(), number: vi.fn(), owns: (f: unknown) => f === me, other: (f: unknown) => (f === me ? rival : me),
    score: { seat: 0, halt: null, struggle: { won: 0, hurts: 30, sides: [{ name: "Spirit Bomb", world: null }, { name: "Tsunami", world: null }] } },
    s: { hud: { set: vi.fn() }, sound: { cheer: vi.fn() }, arena: { crowd: { cheer: vi.fn() } }, banner },
  });
  return { duel, banner };
}

it("keeps the knockout banner when the struggle that ended the round lands", () => {
  const { duel, banner } = pushers(false);
  Reflect.get(duel, "decided").call(duel, true);
  expect(banner).not.toHaveBeenCalled();
  const fight = pushers(true);
  Reflect.get(fight.duel, "decided").call(fight.duel, true);
  expect(fight.banner).toHaveBeenCalledWith("You broke through with", "Spirit Bomb", expect.anything(), undefined);
});

it("shows the attacker a parry that only the other screen saw in time", async () => {
  const { Brawl } = await import("../src/engine/duel/brawl");
  const { Vector3 } = await import("three");
  const body = () => ({ base: (v: InstanceType<typeof Vector3>) => v.set(0, 0, 0), boosts: { size: 1, end: vi.fn(), has: () => false }, hero: { rig: { play: vi.fn() } }, runner: { at: new Vector3(), knock: vi.fn(), stun: 0 }, parried: vi.fn() });
  const me = body(), rival = body(), add = vi.fn();
  const brawl = Object.assign(Object.create(Brawl.prototype), {
    seen: new Set<number>(), things: { all: new Map() }, words: new Map(), hands: new Map(),
    bout: { me, rival, live: () => true, owns: (f: unknown) => f === me, excuse: vi.fn() },
    s: { popups: { add }, particles: { impact: vi.fn(), burst: vi.fn(), ring: vi.fn() }, sound: { tink: vi.fn(), hit: vi.fn() }, freeze: vi.fn(), cam: { shake: vi.fn() }, stage: { camera: {} } },
  });
  // Bo parried my punch number 7. His news says so twice.
  const answer = { seq: 9, kind: "parry", word: 7, use: 0, at: new Vector3(), hit: false };
  brawl.play(rival, answer);
  brawl.play(rival, { ...answer, seq: 10 });
  expect(add).toHaveBeenCalledTimes(1);
  expect(add.mock.calls[0]![0]).toBe("Parried");
  expect(me.runner.knock).toHaveBeenCalledTimes(1);
  expect(me.runner.stun).toBeGreaterThan(0.5);
});

it("carries an answer to a blow from one screen to the other", async () => {
  const { Track, sampleOf, AUTO } = await import("../src/engine/duel/track");
  const { Vector3 } = await import("three");
  const runner = { at: new Vector3(1, 0, 2), vel: new Vector3(), heading: 0, rolling: 0 } as never;
  const s = sampleOf(1000, runner, 0, false, { at: new Vector3(), on: AUTO }, { seq: 5, kind: "dodge", word: 3, use: 1, at: new Vector3(), hit: false }, 0.4);
  const track = new Track(), got = vi.fn();
  track.onDeed = got;
  track.push(s, 1000);
  expect(track.breath).toBe(0.4);
  track.play({ ghost: vi.fn() } as never, 1500, 0.016);
  expect(got).toHaveBeenCalledWith(expect.objectContaining({ kind: "dodge", word: 3, use: 1 }));
});
