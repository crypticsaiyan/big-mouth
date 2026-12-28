import { Box3, Color, DirectionalLight, Fog, OrthographicCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget, type Object3D, type WebGLRenderer } from "three";
import { iconOf, keepIcon } from "./armory-icons";

/**
 * One picture of a thing as it was picked up, from its own model, so the HUD shows exactly what is in the hand.
 * Drawn aside into a small target with the game's renderer, which is borrowed the first time a sign on the floor is drawn.
 */
let painter: WebGLRenderer | null = null;
export const seen = (renderer: WebGLRenderer): void => void (painter ??= renderer);

export function releasePhotos(renderer: WebGLRenderer): void {
  if (painter !== renderer) return;
  painter = null;
  for (const target of targets.values()) target.dispose();
  targets.clear();
}

const SIDE = 128;
const targets = new Map<number, WebGLRenderTarget>();
const busy = new Set<string>(), box = new Box3(), corner = new Vector3(), center = new Vector3(), size = new Vector3(), was = new Color();

/** Starts the picture of `root` under `name`. False while there is nothing to draw with yet. */
export function photograph(name: string, root: Object3D, side = SIDE): boolean {
  if (iconOf(name) || busy.has(name)) return true;
  if (!painter || painter.getContext().isContextLost()) return false;
  const copy = root.clone(), r = painter, scene = new Scene(), lens = new OrthographicCamera(-1, 1, 1, -1, 0.01, 40), sun = new DirectionalLight("#fff1d6", 2.4);
  // The same kind of fog as the arena, far away: one shader less to build.
  scene.fog = new Fog("#ffffff", 1e4, 2e4);
  sun.position.set(-3, 5, 2.5);
  scene.add(sun, sun.target);
  copy.position.set(0, 0, 0);
  copy.quaternion.identity();
  copy.scale.setScalar(1);
  copy.visible = true;
  copy.traverse((o) => void (o.visible = true));
  copy.updateMatrixWorld(true);
  box.setFromObject(copy).getSize(size);
  // Blades stand diagonally, point up and right. Guns look right. Flat stars are seen from above.
  if (size.y > size.z * 1.25 && size.y > size.x) copy.rotation.set(0.85, 0.45, 0, "YXZ");
  else if (size.y < Math.max(size.x, size.z) * 0.3) copy.rotation.z = -1.1;
  copy.updateMatrixWorld(true);
  box.setFromObject(copy).getCenter(center);
  lens.position.copy(center).add(corner.set(-5, 1.6, 1.3));
  lens.lookAt(center);
  lens.updateMatrixWorld();
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(lens.matrixWorldInverse);
    x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
  }
  const half = (Math.max(x1 - x0, y1 - y0) / 2) * 1.06, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  Object.assign(lens, { left: mx - half, right: mx + half, top: my + half, bottom: my - half, near: 0.01, far: 40 });
  lens.updateProjectionMatrix();
  busy.add(name);
  scene.add(copy);
  // Built on the side, so picking something up never waits for a new shader.
  void r.compileAsync(scene, lens).then(() => {
    if (r !== painter || r.getContext().isContextLost()) return void busy.delete(name);
    const target = targets.get(side) ?? new WebGLRenderTarget(side, side, { samples: 4, colorSpace: SRGBColorSpace });
    targets.set(side, target);
    const before = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear;
    r.getClearColor(was);
    r.setRenderTarget(target);
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    r.render(scene, lens);
    const px = new Uint8Array(side * side * 4);
    r.readRenderTargetPixels(target, 0, 0, side, side, px);
    r.setRenderTarget(before);
    r.setClearColor(was, alpha);
    r.autoClear = auto;
    const paper = Object.assign(document.createElement("canvas"), { width: side, height: side }), pen = paper.getContext("2d")!, shot = pen.createImageData(side, side);
    // The graphics card counts rows from the bottom.
    for (let y = 0; y < side; y++) shot.data.set(px.subarray((side - 1 - y) * side * 4, (side - y) * side * 4), y * side * 4);
    pen.putImageData(shot, 0, 0);
    keepIcon(name, paper.toDataURL("image/png"));
    busy.delete(name);
  }).catch(() => busy.delete(name));
  return true;
}
