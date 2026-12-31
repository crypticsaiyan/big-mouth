import { PerspectiveCamera, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { BARE, itemOf } from "../shared/items";
import type { Runner } from "../src/engine/actors/runner";
import { CameraMan } from "../src/engine/camera";
import { Brawl } from "../src/engine/duel/brawl";
import type { Fighter } from "../src/engine/duel/fighter";
import { RING } from "../src/engine/duel/ring";
import { Track, type Deed } from "../src/engine/duel/track";
import type { Word } from "../src/engine/duel/types";

const sample = (t: number, use = 1) => [t, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 9, t, 2, 337, use, 0, 1, 0, 1, 1];

it("drops impossible pictures before they change the clock or queue a deed", () => {
  const track = new Track(), ghost = vi.fn(), heard = vi.fn();
  track.onDeed = heard;
  for (const [i, value] of [[1, RING + 2], [2, 15], [3, -1e308], [4, 17], [5, Infinity], [6, 1e308], [7, 0.5], [8, -1], [10, NaN], [11, 1e308], [13, 50], [18, 500], [20, -1e308]] as const) {
    const s = sample(100);
    s[i] = value;
    track.push(s, 100);
  }
  const runner = { ghost } as unknown as Runner;
  track.play(runner, 300, 0.016);
  expect(ghost).not.toHaveBeenCalled();
  expect(heard).not.toHaveBeenCalled();
  const good = sample(100);
  good.splice(1, 8, RING, 8, 0, 14.16, 0, 45, 0.44, 1);
  track.push(good, 100);
  track.play(runner, 300, 0.016);
  expect(heard).toHaveBeenCalledOnce();
  expect(ghost.mock.calls[0]![0]).toMatchObject({ y: 8, vx: 14.16 });
});

it("skips a bad camera frame and follows the next target normally", () => {
  const camera = new PerspectiveCamera(), cam = new CameraMan(camera), here = new Vector3(), there = new Vector3(5, 0, 0);
  cam.follow(here, there, 2, 9, 0.016);
  cam.update(0);
  const before = camera.position.clone(), yaw = cam.yaw;
  cam.follow(here, new Vector3(NaN, 0, 0), 2, 9, 0.016);
  cam.follow(new Vector3(0, Infinity, 0), there, 2, 9, 0.016);
  cam.update(NaN);
  expect(cam.yaw).toBe(yaw);
  expect(camera.position).toEqual(before);
  cam.follow(here, there, 2, 9, 0.016);
  cam.update(1);
  expect(camera.position.distanceTo(before)).toBeGreaterThan(0);
  expect([...camera.quaternion.toArray(), ...camera.projectionMatrix.elements].every(Number.isFinite)).toBe(true);
});

function fight(name = "minigun", bot = false) {
  let now = 1000;
  const person = (seat: number) => ({
    seat, runner: { at: new Vector3(seat * 5, 0, 0) }, boosts: { size: 1, wide: 0, has: () => false },
    base: (out: Vector3) => out, shield: 0, parrying: 0,
  }) as unknown as Fighter;
  const me = person(0), rival = person(1), hurt = vi.fn(), known = new Map<string, Word>();
  me.foe = rival;
  rival.foe = me;
  const studio = { stage: {}, particles: { impact() {} }, sound: { hit() {} }, freeze() {}, cam: { shake() {} } };
  const bout = { me, crowd: false, foes: (f: Fighter) => [f.foe], of: (seat: number) => (seat ? rival : me), close: () => true, count() {}, known, live: () => true, owns: (f: Fighter) => bot || f === me, share: () => 1, hurt, number() {}, toll() {}, ache() {} };
  const brawl = new Brawl(studio as never, { now: () => now } as never, bout as never);
  const recipe = { ...BARE, name, move: "bullets" } as const, item = itemOf(recipe, 10)!;
  const thing = { id: "x", recipe, item, holder: rival, used: 0 };
  brawl.things.all.set("x", thing as never);
  const punch = vi.fn(), dive = vi.fn(), shot = vi.fn((_: unknown, _to: Vector3, land: () => void) => land());
  Object.assign(brawl, { words: new Map([[337, "x"]]), blows: { punch, dive, shot } });
  const play = (use: number, kind: Deed["kind"] = "shot", at = new Vector3(0, 1, 0)) =>
    brawl.play(rival, { seq: 100000 * use, word: 337, use, kind, at, hit: true });
  return { brawl, rival, me, known, thing, punch, dive, shot, hurt, play, time: (t: number) => { now = t; } };
}

it("checks the magazine and the receiver's clock before spending a shot", () => {
  const f = fight("shotgun");
  for (const n of [0, -1, 1.5, 5, NaN, Infinity]) f.play(n);
  f.play(1, "rocket");
  expect(f.thing.used).toBe(0);
  f.play(1);
  f.play(2);
  expect(f.thing.used).toBe(1);
  f.time(1720);
  f.play(1);
  f.play(2);
  expect(f.hurt).toHaveBeenCalledTimes(2);
});

it("draws misses for distant shooters and stray endpoints", () => {
  const f = fight("shotgun");
  f.rival.runner.at.x = 17;
  f.play(1);
  f.time(1720);
  f.rival.runner.at.x = 5;
  f.play(2, "shot", new Vector3(0, 10, 0));
  expect(f.shot).toHaveBeenCalledTimes(2);
  expect(f.hurt).not.toHaveBeenCalled();
});

it("counts only remaining dives and keeps their cooldown", () => {
  const f = fight();
  const word = { id: "x", seat: 1, recipe: { ...BARE, boost: "fly" }, used: 1 } as Word;
  f.known.set("x", word);
  f.brawl.soar(word);
  for (const n of [1, 1.5, 4, 2, 3]) f.play(n, "dive");
  expect(f.dive).toHaveBeenCalledOnce();
  f.time(2100);
  f.brawl.soar(word);
  f.play(2, "dive");
  f.play(3, "dive");
  expect(f.dive).toHaveBeenCalledTimes(2);
});

it("accepts a series whose first blow was lost on the way", () => {
  const f = fight();
  f.play(1, "punch");
  expect(f.punch).toHaveBeenCalledOnce();
});

it("charges time for lost punches and rejects repeated finishers", () => {
  const f = fight();
  for (const n of [0, 3, 1, 2]) f.play(n, "punch");
  expect(f.punch.mock.calls.map((c) => c[2])).toEqual([0, 1]);
  f.time(1980);
  f.play(3, "punch");
  f.play(3, "punch");
  expect(f.punch.mock.calls.map((c) => c[2])).toEqual([0, 1, 3]);
});

it("leaves practice to the local simulation", () => {
  const f = fight("shotgun", true);
  f.play(1);
  f.play(2);
  expect(f.hurt).toHaveBeenCalledTimes(2);
});

it("keeps a full burst with 200 ms latency, 100 ms jitter and 220 ms relay batches", () => {
  const f = fight(), track = new Track(), batches = new Map<number, number[][]>();
  track.onDeed = (d) => f.brawl.play(f.rival, d);
  const runner = { ghost: ({ x }: { x: number }) => { f.rival.runner.at.x = x; } } as unknown as Runner;
  for (let i = 0; i < 36; i++) {
    const t = 1000 + i * 65, batch = Math.ceil(t / 220);
    const arrival = batch * 220 + 200 + (batch % 2 ? 100 : -100);
    if (!batches.has(arrival)) batches.set(arrival, []);
    const s = sample(t, i + 1);
    s[20] = 2 * Math.sin((t - 200) / 160);
    batches.get(arrival)!.push(s);
  }
  for (let t = 1000; t < 4200; t += 10) {
    f.time(t);
    f.me.runner.at.z = 2 * Math.sin(t / 160);
    for (const s of batches.get(t) ?? []) track.push(s, t);
    track.play(runner, t, 0.01);
  }
  expect(f.hurt).toHaveBeenCalledTimes(36);
});
