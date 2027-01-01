/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_CONVEX_URL?: string;
  readonly VITE_SENTRY_DSN?: string;
}

/** Comes with three.js, but without types. Only what src/engine/gfx/detail.worker.ts uses. */
declare module "three/addons/libs/meshopt_simplifier.module.js" {
  export type Flags = "ErrorAbsolute" | "Prune" | "Permissive";
  export const MeshoptSimplifier: {
    ready: Promise<void>;
    simplifyWithAttributes(index: Uint32Array, places: Float32Array, stride: number, attributes: Float32Array, attributeStride: number, weights: number[], locked: Uint8Array | null, target: number, error: number, flags: Flags[]): [Uint32Array, number];
  };
}

/** A copy of a server module for matches at home, see src/net/home/plugin.ts. */
declare module "*?home";
