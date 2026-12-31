import { readFileSync } from "node:fs";
import { Color, Group, type InstancedBufferAttribute, InstancedMesh, PerspectiveCamera, Quaternion, Vector3, Mesh, ShaderMaterial } from "three";
import { expect, it, vi } from "vitest";
import { CameraMan } from "../src/engine/camera";
import { loadLetters } from "../src/engine/fx/letters";
import { Popups, wordMesh } from "../src/engine/fx/popups";
import { Marks } from "../src/engine/fx/marks";
import { Particles } from "../src/engine/fx/particles";
import { Game } from "../src/engine/game";
import { stageSet } from "../src/engine/weapons/live";
import { HudStore } from "../src/engine/state";

it("keeps equal HUD fields stable even when another field changes", () => {
  const hud = new HudStore(), heard = vi.fn();
  const struggle = { mine: "A", theirs: "B", pos: 0.5, why: "", left: 2, pushes: 1 };
  hud.set({ struggle, ails: ["burn"] });
  const first = hud.get();
  hud.subscribe(heard);
  hud.set({ struggle: { ...struggle }, ails: ["burn"] });
  expect(hud.get()).toBe(first);
  expect(heard).not.toHaveBeenCalled();
  hud.set({ struggle: { ...struggle }, ails: ["chill"] });
  expect(hud.get().struggle).toBe(struggle);
  expect(hud.get().ails).toEqual(["chill"]);
  hud.set({ struggle: { ...struggle, pushes: 2 } });
  expect(heard).toHaveBeenCalledTimes(2);
});

it("judges every step through a hitch and shows the last one once", () => {
  const hud = new HudStore(), camera = new PerspectiveCamera(), cam = new CameraMan(camera);
  const runner = { at: new Vector3() }, hero = { root: { position: runner.at } };
  const me = { runner, hero, shield: 1, offset: new Vector3(), boosts: { has: () => false, size: 1, center: (v: Vector3) => v.set(3, 0, 1) } };
  const update = vi.fn((dt: number) => {
    me.shield -= dt;
    hud.set({ hp: hud.get().hp - 1 });
  });
  const heard = vi.fn(), particles = { update: vi.fn((_dt: number) => {}) }, arena = { screen: {}, center() {}, stand() {}, carry() {}, update: vi.fn() };
  const game = Object.assign(Object.create(Game.prototype), {
    hud, hero, runner, arena, cam, stage: { camera }, duel: { me, seen: me, rival: me, update, present() {} },
    particles, popups: { update: vi.fn() }, marks: new Marks(), focus: new Vector3(), gaze: new Vector3(),
    time: 0, last: 0, elapsed: 0, motion: 0, sparkTime: 0, popupTime: 0, worldTime: 0, breath: 0, freeze: 0.075, replay() {}, finish() {}, draw() {},
  });
  hud.set({ phase: "fight" });
  hud.subscribe(heard);
  game.advance(100, false);
  expect(hud.get().hp).toBe(98);
  expect(particles.update).not.toHaveBeenCalled();
  expect(heard).not.toHaveBeenCalled();
  game.advance(1100, true);
  expect(update).toHaveBeenCalledTimes(22);
  expect(update.mock.calls.slice(0, 3).map(([dt]) => dt)).toEqual([0, 0, 0.05]);
  expect(me.shield).toBeCloseTo(0);
  expect(hud.get().hp).toBe(78);
  expect(cam.yaw).not.toBe(Math.PI);
  expect(heard).toHaveBeenCalledOnce();
  // Effects live through the whole hitch, in fewer and larger bites.
  expect(particles.update.mock.calls.length).toBeLessThan(10);
  expect(arena.update).toHaveBeenCalledTimes(particles.update.mock.calls.length);
  expect(particles.update.mock.calls.reduce((sum, [dt]) => sum + dt, 0)).toBeCloseTo(update.mock.calls.reduce((sum, [dt]) => sum + dt, 0));
});

it("starts a new warning at its own step during catch-up", () => {
  const marks = new Marks();
  marks.circle(1, 0.1);
  marks.skip(0.4);
  marks.circle(1, 0.5);
  marks.update(0.05, 0.45);
  expect(marks.root.children).toHaveLength(1);
  const mark = marks.root.children[0] as Mesh;
  expect(Reflect.get(mark.material, "uniforms").uK.value).toBeCloseTo(0.1);
});

it.each(["star", "shard"] as const)("packs live %s particles with their colors and reuses expired slots", (bit) => {
  const particles = new Particles(), eye = new Vector3(), lens = new Quaternion();
  const burst = (x: number, color: string, life: number) => particles.burst({ at: new Vector3(x, 1, 0), bit, color, count: 1, speed: 0, life });
  burst(1, "#ff0000", 0.01);
  burst(2, "#00ff00", 1);
  particles.update(0.1, eye, lens);
  const pool = particles.root.children.find((o) => o.visible && o instanceof InstancedMesh) as InstancedMesh;
  const pos = (pool.geometry.getAttribute("aPos") ?? pool.instanceMatrix) as InstancedBufferAttribute;
  const tint = (pool.instanceColor ?? pool.geometry.getAttribute("aLook")) as InstancedBufferAttribute;
  expect(pool.count).toBe(1);
  expect(pool.castShadow).toBe(false);
  expect(pos.array[bit === "star" ? 0 : 12]).toBe(2);
  expect(new Color().fromBufferAttribute(tint, 0).g).toBeCloseTo(bit === "star" ? 1 : 0.7);
  expect(pos.updateRanges).toEqual([{ start: 0, count: pos.itemSize }]);
  tint.clearUpdateRanges();
  burst(3, "#0000ff", 1);
  particles.update(0.01, eye, lens);
  expect(pool.count).toBe(2);
  expect(tint.updateRanges).toEqual([{ start: tint.itemSize, count: tint.itemSize }]);
  particles.update(2, eye, lens);
  expect(pool.visible).toBe(false);
  expect(pool.count).toBe(0);
});

it("draws the popup in one mesh and keeps the weapon letters separate", async () => {
  vi.stubGlobal("fetch", async () => new Response(readFileSync("public/fonts/rubik-800.json", "utf8")));
  try {
    await loadLetters();
  } finally {
    vi.unstubAllGlobals();
  }
  const popup = new Popups(), weapon = wordMesh("888", "#ffffff");
  popup.add("888", new Vector3(), "#ffffff");
  expect(popup.root.children).toHaveLength(1);
  expect(weapon.letters).toHaveLength(3);
  let vertices = 0;
  weapon.root.traverse((o) => {
    if (o instanceof Mesh) vertices += o.geometry.getAttribute("position").count;
  });
  const mesh = popup.root.children[0] as Mesh;
  expect(mesh.geometry.getAttribute("position").count * 10).toBeLessThan(vertices);
  const disposed = vi.fn();
  mesh.geometry.addEventListener("dispose", disposed);
  popup.clear();
  expect(disposed).toHaveBeenCalledOnce();
  weapon.dispose();
});

it("releases an interrupted effect but leaves the hero geometry alone", () => {
  const layer = new Group(), set = stageSet(layer);
  new Group().add(layer);
  const orb = new Mesh(undefined, new ShaderMaterial()), copy = new Mesh(undefined, new ShaderMaterial());
  copy.userData.borrowed = true;
  set.add(orb, copy);
  const freed = vi.fn(), kept = vi.fn();
  orb.geometry.addEventListener("dispose", freed);
  copy.geometry.addEventListener("dispose", kept);
  layer.removeFromParent();
  expect(freed).toHaveBeenCalledOnce();
  expect(kept).not.toHaveBeenCalled();
});
