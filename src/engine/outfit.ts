import { Mesh } from "three";
import { freeBody, type Hero } from "./actors/hero";
import type { Matter } from "./gfx/matter";

/** Clothes and accessories share the hero's controls. Their textures belong to the wardrobe. */
export function freeOutfit(hero: Hero): void {
  const paints = new Set(hero.skin);
  hero.root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const paint = o.material as Matter;
    if (paint.matter === hero.skin[0]!.matter) paints.add(paint);
  });
  for (const paint of paints) paint.dispose();
  freeBody(hero.root);
}
