import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { blocks } from "../src/engine/looks/blocks/town";
import { Cover } from "../src/engine/world/cover";
import { SIZE } from "../src/engine/world/size";

const list = blocks(), cover = new Cover(list);
const spot = (b: (typeof list)[number]) => new Vector3(Math.sin(b.angle) * b.far!, 0, Math.cos(b.angle) * b.far!);

describe("the arena of bricks", () => {
  it("looks the same from both corners", () => {
    for (const b of list) {
      const across = spot(b).negate();
      expect(list.some((o) => o.shape === b.shape && spot(o).distanceTo(across) < 0.01)).toBe(true);
    }
  });
  it("keeps the places where a fight begins free", () => {
    for (const at of [new Vector3(0, 0, SIZE.corner), new Vector3(0, 0, -SIZE.corner), new Vector3(1, 0, SIZE.start), new Vector3()]) expect(cover.block(at.clone(), 1.1)).toBe(false);
  });
  it("leaves room to walk between two pieces and along the line", () => {
    const wide = (b: (typeof list)[number]) => (b.wide ?? 1.15) + (b.reach ?? 0);
    list.forEach((a, i) => {
      expect(spot(a).length() + (a.wide ?? 1.15)).toBeLessThan(SIZE.ring);
      for (const b of list.slice(i + 1)) expect(spot(a).distanceTo(spot(b)) - wide(a) - wide(b)).toBeGreaterThan(0.9);
    });
  });
});

describe("a low brick", () => {
  const low = list.find((b) => b.top)!, at = spot(low), top = low.top!;
  it("stops feet on the floor and carries feet above it", () => {
    expect(cover.floor(at)).toBe(0);
    expect(cover.block(at.clone().addScalar(0.1).setY(0), 0.45)).toBe(true);
    expect(cover.floor(at.clone().setY(top + 0.5))).toBe(top);
    expect(cover.block(at.clone().setY(top), 0.45)).toBe(false);
    expect(cover.floor(new Vector3(0, 3, 0))).toBe(0);
  });
  it("lets shots pass over it, a tall piece does not", () => {
    const tall = spot(list.find((b) => !b.top)!), past = (p: Vector3, y: number) => cover.stops(p.clone().multiplyScalar(0.6).setY(y), p.clone().multiplyScalar(1.3).setY(y));
    expect(past(at, 1.2)).toBe(1);
    expect(past(at, 0.4)).toBeLessThan(1);
    expect(past(tall, 1.2)).toBeLessThan(1);
  });
  it("is gone after a boss broke it, and back in the next fight", () => {
    const one = new Cover(blocks());
    expect(one.smash(at.x, at.z, 0.5)).not.toBeNull();
    expect(one.floor(at.clone().setY(top))).toBe(0);
    one.reset();
    expect(one.floor(at.clone().setY(top))).toBe(top);
  });
});
