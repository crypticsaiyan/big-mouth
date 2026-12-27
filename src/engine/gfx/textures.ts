import { LinearSRGBColorSpace, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from "three";

import { asset } from "../looks/look";

const images = new TextureLoader();
const shelf = new Map<string, Texture>();
const coming: Promise<unknown>[] = [];

/** The texture object exists at once and fills in when its picture arrives, so materials can be built any time. */
export function picture(name: string, data = false, flip = false): Texture {
  let t = shelf.get(name);
  if (!t) {
    const made = (t = new Texture());
    made.anisotropy = 8;
    made.flipY = flip;
    made.wrapS = made.wrapT = RepeatWrapping;
    made.colorSpace = data ? LinearSRGBColorSpace : SRGBColorSpace;
    shelf.set(name, made);
    coming.push(images.loadAsync(asset(name, "webp")).then((loaded) => {
      made.image = loaded.image;
      made.needsUpdate = true;
    }).catch(() => console.warn(`Picture ${name} did not load`)));
  }
  return t;
}

/** Resolves when everything asked for so far is here. */
export const pictures = () => Promise.all(coming);
