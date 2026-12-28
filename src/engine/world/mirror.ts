import { HalfFloatType, Matrix4, PerspectiveCamera, Vector3, WebGLRenderTarget, type Camera, type Object3D, type Scene, type WebGLRenderer } from "three";

/** Read by every wet surface: the world upside down, and where to look it up. */
export const reflection = { uMirror: { value: null as unknown }, uMirrorAt: { value: new Matrix4() } };

/** Things with this layer are left out of the reflection. */
export const NO_REFLECTION = 6;

/**
 * Draws the scene a second time, seen from under the street, at a third of the size. Wet asphalt then mirrors neon,
 * fighters and attacks as they really are. Slow machines get it every second or third frame, or not at all.
 */
export class Mirror {
  private target = new WebGLRenderTarget(512, 288, { type: HalfFloatType });
  private lens = new PerspectiveCamera();
  private eye = new Vector3();
  private look = new Vector3();
  private count = 0;
  private seen: boolean[] = [];

  constructor() {
    reflection.uMirror.value = this.target.texture;
  }

  dispose(): void {
    this.target.dispose();
    if (reflection.uMirror.value === this.target.texture) reflection.uMirror.value = null;
  }

  resize(aspect: number): void {
    const h = 300;
    this.target.setSize(Math.round(Math.min(1.9, aspect) * h), h);
  }

  /** `pace` 1 draws it on every frame, 2 on every second one. */
  render(renderer: WebGLRenderer, scene: Scene, camera: Camera & PerspectiveCamera, hide: Object3D[], pace: number): void {
    if (!pace) {
      reflection.uMirror.value = null;
      return;
    }
    if (reflection.uMirror.value && this.count++ % pace) return;
    reflection.uMirror.value = this.target.texture;
    const { lens, eye, look } = this;
    camera.updateMatrixWorld();
    eye.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(look);
    lens.position.set(eye.x, -eye.y, eye.z);
    lens.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    lens.up.y *= -1;
    lens.lookAt(eye.x + look.x, -(eye.y + look.y), eye.z + look.z);
    lens.near = camera.near;
    lens.far = camera.far;
    lens.updateMatrixWorld();
    lens.projectionMatrix.copy(camera.projectionMatrix);
    lens.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    reflection.uMirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(lens.projectionMatrix).multiply(lens.matrixWorldInverse);
    for (let i = 0; i < hide.length; i++) {
      this.seen[i] = hide[i]!.visible;
      hide[i]!.visible = false;
    }
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, lens);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = shadows;
    for (let i = 0; i < hide.length; i++) hide[i]!.visible = this.seen[i]!;
  }
}
