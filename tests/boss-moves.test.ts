import { Group, Vector3 } from "three";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { BOOST, BOOSTS, restores } from "../shared/boosts";
import { BOSS_ORDER, type BossId } from "../shared/bosses";
import { BossBrain, isSure, TEMPER, type Move } from "../src/engine/bossBrain";
import type { Duel } from "../src/engine/bossMoves";

vi.mock("three/examples/jsm/loaders/TTFLoader.js", () => ({}));
let BossMoves: typeof import("../src/engine/bossMoves").BossMoves;
beforeAll(async () => ({ BossMoves } = await import("../src/engine/bossMoves")));

/** A boss without a stage, and a hero who does what `feet` says on every step. */
function fight(id: BossId, kind: Move, feet: (hero: Vector3, t: number, boss: Vector3) => void) {
  const hero = new Vector3(0, 0, 9), hits: { amount: number; sure: boolean }[] = [], nothing = () => {};
  const mark = { place: nothing };
  const boss = {
    id, root: new Group(), rig: { play: nothing, stop: nothing }, clips: {}, hand: (out: Vector3) => out.set(0, 4, 0),
  };
  const duel = {
    // The boss is fooled about where the hero is, and the hero rolls all the time.
    runner: { at: hero, vel: new Vector3(), untouchable: true }, hero,
    marks: { circle: () => mark, lane: () => mark, arc: () => mark, wave: nothing, clear: nothing },
    particles: { burst: nothing, ring: nothing }, sound: { warn: nothing, roar: nothing, whoosh: nothing, boom: nothing, land: nothing },
    cam: { shake: nothing }, weapons: new Group(), cover: { block: nothing, smash: () => new Vector3() },
    ammo: () => new Group(), junk: () => new Group(), hurt: (amount: number, _: Vector3, sure: boolean) => void hits.push({ amount, sure }), warn: nothing, crashed: nothing,
  };
  const moves = new BossMoves(boss as never, duel as unknown as Duel);
  Reflect.get(moves, "start").call(moves, kind);
  let t = 0;
  for (; t < 8 && moves.attacking; t += 1 / 60) {
    feet(hero, t, boss.root.position);
    moves.update(1 / 60, true);
  }
  return { hits, over: !moves.attacking };
}
const flee = (speed: number) => (hero: Vector3, t: number, boss: Vector3) => {
  const a = Math.atan2(hero.x - boss.x, hero.z - boss.z) + 0.3;
  hero.x += (Math.sin(a) * speed) / 60;
  hero.z += (Math.cos(a) * speed) / 60;
  const r = Math.hypot(hero.x, hero.z);
  if (r > 18) hero.multiplyScalar(18 / r);
  hero.y = 2 + Math.sin(t * 5) * 1.5;
};

describe("attacks that nobody dodges", () => {
  it.each(["hunt", "quake"] as const)("%s arrives exactly once, however fast and high somebody runs", (kind) => {
    for (const speed of [0, 6.6, 12.5]) {
      const { hits, over } = fight("champion", kind, flee(speed));
      expect(hits, `at ${speed} m/s`).toHaveLength(1);
      expect(hits[0]!.sure).toBe(true);
      expect(over).toBe(true);
    }
  });
  it("leaves the other attacks to good feet", () => {
    const { hits } = fight("rustalot", "slam", flee(12.5));
    expect(hits).toHaveLength(0);
  });
  it.each(BOSS_ORDER)("%s uses its own again and again, but not all the time", (id) => {
    const brain = new BossBrain(id), at: number[] = [], seen = new Set<Move>();
    for (let t = 0; t < 600; t += 0.05) {
      brain.tick(0.05);
      const move = brain.update(0.05, 1, 0, 5);
      if (!move || !isSure(move)) continue;
      at.push(t);
      seen.add(move);
    }
    expect([...seen].sort()).toEqual([...TEMPER[id].sure.moves].sort());
    const gaps = at.slice(1).map((t, i) => t - at[i]!);
    expect(Math.min(...gaps)).toBeGreaterThan(TEMPER[id].sure.every * 0.8);
    expect(Math.max(...gaps)).toBeLessThan(TEMPER[id].sure.every * 1.15 + 3);
  });
});

it("knows every boost that gives health back", () => {
  expect(BOOSTS.filter(restores)).toEqual(["heal", "vampire"]);
  expect(BOOSTS.filter((b) => BOOST[b].heals || BOOST[b].drinks)).toEqual(BOOSTS.filter(restores));
});
