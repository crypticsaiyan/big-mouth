import { Group } from "three";
import type { BossId } from "../../../shared/bosses";
import { P } from "../gfx/palette";
import { G, matrixOf, Sculpt, sharedMatter } from "../gfx/sculpt";
import { addPart, FINISH } from "../weapons/parts";

export interface Junk {
  /** Something this boss throws, a fresh copy each time. */
  make(id: BossId): Group;
}

/** What the bosses of the town throw. */
export class StreetJunk implements Junk {
  private props = new Map<BossId, Group>();

  make(id: BossId): Group {
    let g = this.props.get(id);
    if (!g) {
      const s = new Sculpt();
      if (id === "soup") {
        // A fish cake with a swirl, the size of a tire, still steaming.
        s.add(G.rod(0.5, 0.5, 20), { rot: [90, 0, 0], scale: [1.5, 0.5, 1.5], color: "#fff6e8" });
        for (let i = 0; i < 12; i++) s.add(G.rod(0.5, 0.5, 8), { at: [Math.sin(i * 0.5236) * 0.76, Math.cos(i * 0.5236) * 0.76, 0], rot: [90, 0, 0], scale: [0.34, 0.5, 0.34], color: "#fff6e8" });
        for (let i = 0; i < 16; i++) for (const z of [-0.26, 0.26]) s.add(G.ball(6), { at: [Math.sin(i * 0.62) * (0.08 + i * 0.03), Math.cos(i * 0.62) * (0.08 + i * 0.03), z], scale: [0.2, 0.2, 0.08], color: "#ff5f8a" });
      } else if (id === "rustalot") {
        // A car wheel, thrown like a discus.
        s.add(G.rod(0.5, 0.5, 24), { rot: [90, 0, 0], scale: [1.6, 0.5, 1.6], color: "#251a47" });
        for (let i = 0; i < 16; i++) s.add(G.box(0.02), { at: [Math.sin(i * 0.3927) * 0.8, Math.cos(i * 0.3927) * 0.8, 0], rot: [0, 0, -i * 22.5], scale: [0.14, 0.12, 0.52], color: "#17102b" });
        s.add(G.rod(0.5, 0.5, 20), { rot: [90, 0, 0], scale: [0.95, 0.54, 0.95], color: "#c9c6dc", metal: 1 });
        for (let i = 0; i < 5; i++) s.add(G.box(0.04), { at: [Math.sin(i * 1.2566) * 0.24, Math.cos(i * 1.2566) * 0.24, 0], rot: [0, 0, -i * 72], scale: [0.13, 0.42, 0.6], color: "#8f93ad", metal: 1 });
        s.add(G.rod(0.5, 0.5, 10), { rot: [90, 0, 0], scale: [0.24, 0.62, 0.24], color: "#ff7d14" });
      } else {
        addPart(s, "star", P.bulb, FINISH.gold, matrixOf([0, 0, 0], [90, 0, 0], [2, 2, 1.8]));
      }
      g = s.build(sharedMatter);
      this.props.set(id, g);
    }
    const copy = new Group();
    copy.add(g.clone());
    return copy;
  }
}
