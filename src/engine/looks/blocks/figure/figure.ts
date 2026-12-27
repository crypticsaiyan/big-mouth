import type { Outfit, SetId } from "../../../../../shared/outfit";
import type { Body } from "../../../actors/body";
import type { Clay } from "../../../gfx/clay";
import { matter } from "../../../gfx/matter";
import { wear } from "../../wear";
import { head } from "./head";
import type { Cut } from "./mesh";
import { JOINTS } from "./folds";
import { legs, top } from "./suit";

const crowns: Record<SetId, NonNullable<Body["crown"]>> = {
  loudmouth: { y: 0.64, r: 0.266, z: 0.026 },
  popstar: { y: 0.602, r: 0.211, z: 0.044 },
  agent: { y: 0.707, r: 0.232, z: -0.018 },
  grandma: { y: 0.696, r: 0.221, z: -0.092 },
  shark: { y: 0.694, r: 0.255, z: 0.055 },
  robot: { y: 0.581, r: 0.261, z: -0.014 },
};

const patterns = new Map<string, Cut>();

export function figure(outfit: Outfit): Body {
  const paint = matter();
  const parts: Clay["parts"] = [];
  const packed = outfit.top === "shark" && outfit.back !== "none" && outfit.back !== "balloon";
  const fitted = outfit.hat !== "none" && outfit.hat !== "halo" && outfit.hat !== "horns";
  function dress(slot: "head" | "top" | "legs", make: (set: SetId, fit: boolean) => Cut) {
    const fit = (slot === "top" && packed) || (slot === "head" && fitted);
    const key = slot + outfit[slot] + (fit ? "-fitted" : "");
    let cut = patterns.get(key);
    if (!cut) patterns.set(key, cut = make(outfit[slot], fit));
    for (const cast of cut) parts.push(cast(outfit[`${slot}Dye`], outfit.tone));
  }
  dress("head", head);
  dress("top", top);
  dress("legs", legs);
  const crown = crowns[outfit.head];
  const lift = { none: 0, halo: 0, crown: 0, cone: 0, pot: 0.039, tophat: -0.051,
    duck: outfit.head === "agent" ? -0.078 : -0.051,
    propeller: outfit.head === "agent" || outfit.head === "loudmouth" ? -0.036 : 0,
    horns: outfit.head === "agent" ? -0.089 : 0,
  }[outfit.hat];
  return wear({
    clay: { joints: JOINTS, parts }, skin: [paint], paint: () => paint,
    crown: { ...crown, y: crown.y + lift },
    spine: { y: 0.254, z: outfit.top === "robot" ? -0.264 : outfit.top === "grandma" ? -0.25 : -0.217 },
  }, outfit);
}
