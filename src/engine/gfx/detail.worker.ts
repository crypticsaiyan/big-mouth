import { MeshoptSimplifier, type Flags } from "three/addons/libs/meshopt_simplifier.module.js";

export interface Job {
  id: number;
  /** Corners of the triangles, places of the corners, and what else must not blur: normals, colors, bones. */
  index: Uint32Array;
  place: Float32Array;
  traits: Float32Array;
  weights: number[];
  /** The same for shadows, which have no color and no shine. */
  dark: number[];
  errors: readonly number[];
}
/** The lighter lists, each with the error it was made for. */
export interface Done {
  id: number;
  lists: { index: Uint32Array; error: number; dark: boolean }[];
}

// Said out loud, so the page stops sending work.
MeshoptSimplifier.ready.catch((e: unknown) => setTimeout(() => { throw e; }));

onmessage = async ({ data }: MessageEvent<Job>) => {
  const { id, index, place, traits, weights, dark, errors } = data, lists: Done["lists"] = [];
  const lighter = (weights: number[], flags: Flags[], errors: readonly number[], dark: boolean) => {
    let least = index.length;
    for (const error of errors) {
      const [light] = MeshoptSimplifier.simplifyWithAttributes(index, place, 3, traits, weights.length, weights, null, 0, error, flags);
      // A list that saves next to nothing is not worth its memory.
      if (!light.length || light.length > least * 0.85) continue;
      least = light.length;
      lists.push({ index: light, error, dark });
    }
  };
  try {
    await MeshoptSimplifier.ready;
    lighter(weights, ["ErrorAbsolute", "Prune"], errors, false);
    // The points of a shadow map are between one and six centimeters wide.
    lighter(dark, ["ErrorAbsolute", "Prune", "Permissive"], errors.slice(2, 7), true);
  } catch {
    // This shape stays as heavy as it is.
    lists.length = 0;
  }
  postMessage({ id, lists } satisfies Done, { transfer: lists.map((l) => l.index.buffer) });
};
