import { Group } from "three";
import type { BossId } from "../../../../shared/bosses";
import type { Desk } from "../../world/pressDesk";
import { P } from "../../gfx/palette";
import { matter } from "../../gfx/matter";
import { G, matrixOf, Sculpt, sharedMatter } from "../../gfx/sculpt";
import { addPart, FINISH } from "../../weapons/parts";

/** The post-fight desk: a table, a tangle of microphones and one glass of water. Also hands out boss projectiles. */
export class ScribeDesk implements Desk {
  readonly root = new Group();
  private props = new Map<BossId, Group>();

  constructor() {
    const s = new Sculpt();
    const wood = "#3a2617", brass = "#8a6a34", wax = "#d8c7a0";
    s.add(G.box(0.05), { at: [0, 1.9, 3.1], scale: [8.6, 0.24, 1.6], color: wood, gloss: 0.35, wear: 0.3 });
    for (let i = 0; i < 6; i++) s.add(G.box(0.03), { at: [-3.5 + i * 1.4, 0.92, 3.3], scale: [1.34, 1.8, 0.24], color: i % 2 ? "#33210f" : wood, gloss: 0.25, wear: 0.3 });
    for (const y of [0.35, 1.5]) s.add(G.box(0.04), { at: [0, y, 3.44], scale: [8.5, 0.16, 0.08], color: "#4a4540", metal: 1, wear: 0.4 });
    // The scribes brought every microphone they own.
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.44 + (i % 2) * 0.1;
      s.add(G.rod(), { at: [x, 2.34, 3.3 - (i % 2) * 0.16], rot: [-18 + (i % 3) * 5, 0, -x * 9], scale: [0.07, 0.85, 0.07], color: "#2a2826", metal: 1 });
      s.add(G.ball(14), { at: [x * 0.86, 2.86, 3.12 - (i % 2) * 0.16], scale: [0.3, 0.38, 0.3], color: i % 3 ? "#3b3833" : brass, metal: 1, gloss: 0.3 });
      s.add(G.rod(), { at: [x * 0.88, 2.68, 3.16 - (i % 2) * 0.16], scale: [0.24, 0.1, 0.24], color: brass, metal: 1, gloss: 0.6 });
    }
    for (const [x, h] of [[-3.7, 0.5], [-3.3, 0.8], [-2.95, 0.36], [3.1, 0.7], [3.5, 0.42], [3.8, 0.86]] as const) {
      s.add(G.rod(0.5, 0.46), { at: [x, 2.02 + h / 2, 3.1], scale: [0.24, h, 0.24], color: wax, gloss: 0.35 });
      s.add(G.ball(8), { at: [x, 2.14 + h, 3.1], scale: [0.09, 0.24, 0.09], color: "#ffb54a", glow: 1 });
    }
    this.root.add(s.build(sharedMatter));
    this.root.visible = false;
  }

  junk(id: BossId): Group {
    let g = this.props.get(id);
    if (!g) {
      const s = new Sculpt();
      if (id === "soup") {
        s.add(G.ball(24), { scale: [1.5, 1.4, 1.5], color: "#5a2c17", gloss: 0.3 });
        for (let i = 0; i < 7; i++) s.add(G.ball(8), { at: [Math.sin(i * 2.4) * 0.6, Math.cos(i * 3.7) * 0.55, Math.cos(i * 2.4) * 0.6], scale: 0.55, color: i % 2 ? "#8a3c18" : "#3b1c10" });
      } else if (id === "rustalot") {
        addPart(s, "gear", "#7d7a76", FINISH.metal, matrixOf([0, 0, 0], [90, 0, 0], [2, 2, 1.7]));
        s.add(G.ball(12), { scale: [0.7, 0.8, 0.7], color: "#6e3a1e", metal: 0.6 });
      } else {
        addPart(s, "star", P.bulb, FINISH.gold, matrixOf([0, 0, 0], [90, 0, 0], [2, 2, 1.8]));
      }
      // Straight from the pot: a burnt lump with embers in its cracks.
      g = s.build(id === "soup" ? matter({ relic: true, aura: 0.5, auraColor: "#ff5a14", grain: 1.2 }) : sharedMatter);
      this.props.set(id, g);
    }
    const copy = new Group();
    copy.add(g.clone());
    return copy;
  }
}
