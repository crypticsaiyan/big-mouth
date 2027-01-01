import { BackSide, Bone, BoxGeometry, BufferAttribute, Color, DataTexture, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Skeleton, SkinnedMesh, Sprite, SpriteMaterial, type BufferGeometry, type Material, type Object3D } from "three";
import { matter } from "../gfx/matter";
import type { Stage } from "../gfx/stage";
import { LETTERS, prepare } from "./letters";
import { Marks } from "./marks";
import { warmPuff } from "./particles";
import { shade, afterimage } from "./shade";
import { shaft } from "./shaft";
import { sheet, warmSheets } from "./sheets";

const frame = () => new Promise((done) => requestAnimationFrame(done));

/** One of each kind of paint in every way the fight uses it. Three.js builds a shader of its own for each of them. */
function samples(): Object3D[] {
  const g = new BoxGeometry(1, 1, 1), all: Object3D[] = [], n = g.getAttribute("position").count;
  const plain = (m: Material, get = false, geometry: BufferGeometry = g) => {
    const mesh = new Mesh(geometry, m);
    mesh.castShadow = mesh.receiveShadow = get;
    all.push(mesh);
  };
  const many = (m: Material, get: boolean, tinted: boolean) => {
    const mesh = new InstancedMesh(g, m, 1);
    if (tinted) mesh.setColorAt(0, new Color());
    mesh.castShadow = true;
    mesh.receiveShadow = get;
    all.push(mesh);
  };
  const bones = new Skeleton([new Bone()]), body = g.clone();
  body.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(n * 4), 4));
  body.setAttribute("skinWeight", new BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  const bent = (m: Material, get = false) => {
    const mesh = new SkinnedMesh(body, m);
    mesh.bind(bones);
    mesh.castShadow = mesh.receiveShadow = get;
    all.push(mesh);
  };
  const solid = matter(), forged = matter({ relic: true }), glass = matter({ transparent: true });
  for (const get of [true, false]) {
    for (const m of [solid, forged, glass, matter({ side: DoubleSide })]) plain(m, get);
    for (const tinted of [true, false]) many(solid, get, tinted);
    bent(solid, get);
  }
  for (const m of [new MeshBasicMaterial({ fog: false }), new MeshBasicMaterial({ fog: false, side: BackSide }), new MeshBasicMaterial({ fog: false, transparent: true, depthWrite: false })]) plain(m);
  // Damage numbers have no normals. Three.js makes a different shader for them.
  plain(new MeshBasicMaterial({ fog: false, vertexColors: true }), false, g.clone().deleteAttribute("normal"));
  all.push(warmPuff());
  for (const m of [shade("#ffffff"), afterimage("#ffffff")]) {
    plain(m);
    bent(m);
  }
  const dot = new DataTexture(new Uint8Array(4), 1, 1);
  dot.needsUpdate = true;
  all.push(shaft("#ffffff"), ...[null, dot].map((map) => new Sprite(new SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false }))));
  for (const m of [...warmSheets(), sheet("aura", "#ffffff", BackSide)]) plain(m);
  const marks = new Marks();
  marks.circle(1, 1);
  marks.wave(0, 0, 0, 1, 1);
  marks.root.traverse((o) => (o as Mesh).isMesh && plain((o as Mesh).material as Material, false, (o as Mesh).geometry));
  return all;
}

/** Shaders that are built stay built as long as somebody holds them. */
const samplesByStage = new WeakMap<Stage, Object3D[]>();

/**
 * Builds every shader an attack can need while the title is on the screen, so the first use of an attack does not stop
 * the picture. The graphics driver finishes a shader only when something is drawn with it, so each sample is really
 * drawn once, too small to see. All of it waits until the title can be clicked, and it takes small steps.
 */
export async function warmUp(stage: Stage, gone: () => boolean): Promise<void> {
  // The first pictures matter more.
  for (let i = 0; i < 3; i++) await frame();
  if (gone()) return;
  const rack = new Group();
  const kept = samplesByStage.get(stage) ?? samples();
  samplesByStage.set(stage, kept);
  for (const mesh of kept) {
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.scale.setScalar(1e-5);
    rack.add(mesh);
  }
  stage.scene.add(rack);
  // The driver works on these beside the game.
  for (let i = 0; i < kept.length; i += 6) {
    for (const mesh of kept.slice(i, i + 6)) stage.warm(mesh);
    await frame();
    if (gone()) return void rack.removeFromParent();
  }
  await stage.warmed();
  if (gone()) return void rack.removeFromParent();
  for (const mesh of kept) {
    mesh.visible = true;
    await frame();
    if (gone()) return void rack.removeFromParent();
    mesh.visible = false;
  }
  rack.removeFromParent();
  for (const char of LETTERS) {
    prepare(char);
    await frame();
    if (gone()) return;
  }
}
