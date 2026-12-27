/** Developer turntable for looking at models. Not part of the production build. */
import "./ui/fonts.css";
import { CylinderGeometry, Mesh, PlaneGeometry, Vector3 } from "three";
import { sheet, view, type Sheet } from "./engine/fx/sheets";
import { STARTER } from "../shared/armoryStarter";
import type { Recipe } from "../shared/recipe";
import { heroClips } from "./engine/actors/hero";
import { look } from "./engine/looks/look";
import { wearable } from "../shared/outfit";
import { Runner } from "./engine/actors/runner";
import { loadCast } from "./engine/actors/cast";
import type { BossActor } from "./engine/actors/boss";
import { loadLetters } from "./engine/fx/letters";
import { Stage } from "./engine/gfx/stage";
import { buildWeapon } from "./engine/weapons/builder";
import { loadRelics } from "./engine/weapons/relics";

const q = new URLSearchParams(location.search);
const n = (k: string, d: number) => Number(q.get(k) ?? d);
const [cast] = await Promise.all([loadCast(wearable(Object.fromEntries([...q].map(([k, v]) => [k, /^\d+$/.test(v) ? Number(v) : v]))), q.get("boss") === "soup" || q.get("boss") === "champion" ? (q.get("boss") as "soup") : undefined), loadLetters(), document.fonts.load(`800 20px "${look.letters.family}"`)]);
const stage = new Stage(document.querySelector("canvas")!);
const arena = cast.kit.world(stage.scene, stage.renderer);
const hero = cast.first;
hero.root.position.set(n("hx", 1.6), 0, n("hz", 7.5));
hero.root.rotation.y = (n("hr", 150) * Math.PI) / 180;
hero.mouth = n("open", 0);
stage.scene.add(hero.root);
let boss: BossActor | null = null;
if (q.get("boss") !== "none") {
  boss = cast.boss((q.get("boss") ?? "rustalot") as BossActor["id"]);
  stage.scene.add(boss.root);
  boss.damage(n("dmg", 0) as 0 | 1 | 2);
  boss.talk = n("talk", 0);
  const clip = q.get("clip") as keyof BossActor["clips"] | null;
  if (clip) boss.rig.play(boss.clips[clip]);
}
if (q.get("weapons")) {
  await loadRelics();
  const list: Recipe[] = q.get("weapons") === "bench" ? await (await fetch("/node_modules/.cache/forge-bench.json", { cache: "no-store" })).json() : [...STARTER];
  if (q.get("names")) list.splice(0, list.length, ...q.get("names")!.split(",").map((name) => ({ ...STARTER[0]!, name })));
  list.slice(n("from", 0), n("from", 0) + 15).forEach((r, i) => {
    const w = buildWeapon(r);
    w.fuse();
    w.root.scale.setScalar(2.2);
    w.root.position.set(((i % 5) - 2) * 2.9, 6.4 - Math.floor(i / 5) * 2.7, 6);
    w.root.rotation.set(0.25, n("spin", -0.6), 0);
    stage.scene.add(w.root);
  });
}
arena.resize(innerWidth / innerHeight);
if (boss) arena.stand(0, boss.root.position, boss.height, 1.05);
arena.stand(1, hero.root.position, 1.9, 0.4);
stage.camera.position.set(n("cx", 2.4), n("cy", 4.6), n("cz", 14.5));
stage.camera.fov = n("fov", 42);
stage.camera.updateProjectionMatrix();
stage.camera.lookAt(n("lx", 0), n("ly", 3.4), n("lz", 0));
view.uView.value = [innerWidth, innerHeight];
addEventListener("resize", () => stage.resize());
(window as never as { lab: unknown }).lab = { stage, arena };
let last = performance.now();
let t = 0;
if (q.get("sheets")) {
  // Every attack drawing at five moments of its life.
  const kinds = q.get("sheets")!.split(",") as Sheet[];
  kinds.forEach((kind, row) => [0.08, 0.2, 0.4, 0.62, 0.85].forEach((k, i) => {
    const m = sheet(kind, q.get("tint") ? `#${q.get("tint")}` : "#8a5cff");
    m.uniforms.uK!.value = k;
    m.uniforms.uT!.value = k * 1.3;
    const mesh = new Mesh(kind === "aura" || kind === "pillar" ? new CylinderGeometry(0.3, 0.4, 1.9, 40, 1, true) : new PlaneGeometry(2, 2), m);
    mesh.position.set((i - 2) * 2.1, 6.6 - row * 2.1, 6);
    if (kind === "slash") mesh.scale.y = 0.5;
    if (kind === "cut") mesh.scale.y = 0.06;
    stage.scene.add(mesh);
  }));
}
// Motion studies: a script moves the clock and the camera walks along. See scripts/motion.mjs.
if (q.get("motion")) {
  const runner = new Runner(hero);
  arena.cover.root.visible = false;
  runner.reset(-9, 2, Math.PI / 2);
  const study = { t: 0, runner, hero, boss, bossGo: { x: 0, z: 0, turn: 0 }, who: q.get("motion"), side: n("side", 1), run(seconds: number) {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      this.t += 1 / 60;
      runner.update(1 / 60, Math.PI / 2, 0, true, 1);
      hero.root.scale.setScalar(1.12);
      runner.pose(new Vector3());
      hero.update(1 / 60, this.t);
      if (boss) {
        boss.root.position.x += this.bossGo.x / 60;
        boss.root.position.z += this.bossGo.z / 60;
        boss.root.rotation.y += this.bossGo.turn / 60;
        boss.update(1 / 60, this.t);
      }
    }
    const big = this.who === "boss" && boss, at = big ? boss!.root.position : hero.root.position, far = big ? 10 : 3.6, high = big ? 3 : 1;
    stage.camera.position.set(at.x + Math.sin(this.side * 0.9) * far * 0.6, high * 1.25, at.z + Math.cos(this.side * 0.9) * far);
    stage.camera.position.y += at.y * 0.8;
    stage.camera.lookAt(at.x, high + at.y * 0.8, at.z);
    arena.stand(1, hero.root.position, 1.9, 0.4);
    if (boss) arena.stand(0, boss.root.position, boss.height, 1.05);
  }, clip(name: string) {
    if (this.who === "boss") boss!.rig.play(boss!.clips[name as "slam"]);
    else hero.rig.play(heroClips[name as "throw"]);
  } };
  study.run(1);
  (window as never as { study: unknown }).study = study;
}
const freeze = q.get("motion") ? 0 : n("at", 0);
if (freeze) {
  for (; t < freeze; t += 1 / 60) {
    boss?.update(1 / 60, t);
    hero.update(1 / 60, t);
  }
}
stage.renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;
  const adt = freeze ? 0 : dt;
  if (!q.get("motion")) {
    hero.update(adt, t);
    boss?.update(adt, t);
  }
  arena.update(dt, t);
  arena.reflect(stage.renderer, stage.scene, stage.camera, 1);
  stage.render(dt, t);
  (window as never as { info: unknown }).info = { calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, ms: stage.frameMs };
});
