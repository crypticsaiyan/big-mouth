import { Frustum, InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { baseplate } from "../src/engine/looks/blocks/plate";
import { blocks, crowded } from "../src/engine/looks/blocks/town";
import { Cover } from "../src/engine/world/cover";
import { CROWDED, grown, SIZE } from "../src/engine/world/size";

const list = blocks(), cover = new Cover(list);
const spot = (b: (typeof list)[number]) => new Vector3(Math.sin(b.angle) * b.far!, 0, Math.cos(b.angle) * b.far!);

describe("the arena of bricks", () => {
  it("puts the same studs back after a turn, a wider ring and a flat floor", () => {
    const floor = baseplate(300), camera = new PerspectiveCamera(50, 2, 0.15, 420), view = new Frustum();
    const studs = floor.root.children.filter((o) => o instanceof InstancedMesh);
    const watch = (x: number, level = 1) => {
      camera.position.set(x, 2.4, 13);
      camera.lookAt(0, 1.6, 0);
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      floor.watch(camera, level, view);
      return studs.filter((o) => o.visible).map((o) => o.instanceMatrix.array.slice(0, o.count * 16));
    };
    const first = watch(-2);
    expect(first.length).toBeGreaterThan(0);
    const versions = () => studs.map((o) => o.instanceMatrix.version);
    const before = versions();
    watch(-2);
    expect(versions()).toEqual(before);
    floor.widen(true);
    watch(9);
    expect(watch(9, 4)).toEqual([]);
    floor.widen(false);
    expect(watch(-2)).toEqual(first);
  });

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

describe("the arena for six", () => {
  const all = crowded(), size = grown(SIZE, CROWDED), wide = (b: (typeof all)[number]) => (b.wide ?? 1.15) + (b.reach ?? 0);
  it("has more floor for everybody and looks the same from every second place", () => {
    expect(size.ring ** 2 / SIZE.ring ** 2).toBeGreaterThan(1.7);
    for (const b of all) {
      const turned = spot(b).applyAxisAngle(new Vector3(0, 1, 0), (Math.PI * 2) / 3);
      expect(all.some((o) => o.shape === b.shape && spot(o).distanceTo(turned) < 0.01)).toBe(true);
    }
  });
  it("puts everybody the same distance from a car, a pile and both low bricks", () => {
    const near = (seat: number) => [...new Set(all.map((b) => b.shape))].map((shape) => Math.min(...all.filter((b) => b.shape === shape).map((b) => spot(b).distanceTo(new Vector3(Math.sin((seat * Math.PI) / 3), 0, Math.cos((seat * Math.PI) / 3)).multiplyScalar(size.corner * 1.35)))));
    for (let seat = 1; seat < 6; seat++) near(seat).forEach((d, i) => expect(d).toBeCloseTo(near(0)[i]!, 5));
  });
  it("leaves the starting places, the last two and the ways between the pieces free", () => {
    const six = new Cover(blocks(), all);
    six.widen(true);
    for (let seat = 0; seat < 6; seat++) expect(six.block(new Vector3(Math.sin((seat * Math.PI) / 3), 0, Math.cos((seat * Math.PI) / 3)).multiplyScalar(size.corner * 1.35), 1.1)).toBe(false);
    for (const z of [6, -6, SIZE.corner, -SIZE.corner]) expect(six.block(new Vector3(0, 0, z), 1.1)).toBe(false);
    all.forEach((a, i) => {
      expect(spot(a).length() + wide(a)).toBeLessThan(size.ring - 1);
      for (const b of all.slice(i + 1)) expect(spot(a).distanceTo(spot(b)) - wide(a) - wide(b)).toBeGreaterThan(0.9);
    });
  });
  it("goes back to the usual pieces for two", () => {
    const one = new Cover(blocks(), all), near = new Vector3(0.1, 0, 0), car = spot(all[0]!).add(near), old = spot(list[0]!).add(near);
    one.widen(true);
    expect([one.block(car.clone(), 0.45), one.block(old.clone(), 0.45)]).toEqual([true, false]);
    one.widen(false);
    expect([one.block(car.clone(), 0.45), one.block(old.clone(), 0.45)]).toEqual([false, true]);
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
