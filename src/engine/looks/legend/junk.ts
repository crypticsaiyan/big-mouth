import { Group } from "three";
import type { BossId } from "../../../../shared/bosses";
import type { Junk } from "../../world/junk";
import { P } from "../../gfx/palette";
import { matter } from "../../gfx/matter";
import { G, matrixOf, Sculpt, sharedMatter } from "../../gfx/sculpt";
import { addPart, FINISH } from "../../weapons/parts";

/** What the bosses of the ruins throw. */
export class RuinJunk implements Junk {
  private props = new Map<BossId, Group>();

  make(id: BossId): Group {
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
