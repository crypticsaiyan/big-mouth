import type { Vector3 } from "three";
import type { MoveStage } from "./stage";

/** The last hit takes the remainder, including any rounding from earlier hits. */
export function splitHits(s: MoveStage, count: number, first?: number) {
  const part = first === undefined ? 1 / count : (1 - first) / (count - 1);
  let landed = 0, dealt = 0;
  return (at: Vector3) => {
    const last = ++landed === count;
    const share = last ? 1 - dealt : landed === 1 ? first ?? part : part;
    dealt += share;
    s.hit(share, last, at);
  };
}
