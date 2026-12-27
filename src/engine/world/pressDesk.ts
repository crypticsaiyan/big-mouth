import { Group } from "three";
import type { BossId } from "../../../shared/bosses";
import { P } from "../gfx/palette";
import { G, matrixOf, Sculpt, sharedMatter } from "../gfx/sculpt";
import { addPart, FINISH } from "../weapons/parts";

export interface Desk {
  root: Group;
  /** Something this boss throws, a fresh copy each time. */
  junk(id: BossId): Group;
}

/** The post-fight desk: a table, a tangle of microphones and a few water bottles. Also hands out boss projectiles. */
export class PressDesk implements Desk {
  readonly root = new Group();
  private props = new Map<BossId, Group>();

  constructor() {
    const s = new Sculpt();
    const cream = "#fdf0dc", ink = "#251a47", orange = "#ff7d14", steel = "#c9c6dc";
    // A folding table with a printed cloth, wheeled onto the crossing a minute ago.
    s.add(G.box(0.04), { at: [0, 1.92, 3.1], scale: [8.6, 0.12, 1.7], color: cream });
    s.add(G.box(0.02), { at: [0, 1.0, 3.92], scale: [8.6, 1.78, 0.06], color: ink });
    s.add(G.box(0.02), { at: [0, 1.72, 3.96], scale: [8.6, 0.2, 0.04], color: orange });
    // Big Mouth's smile, sewn on the front.
    s.add(G.box(0.12), { at: [0, 0.98, 3.97], scale: [2.6, 0.92, 0.05], color: "#ff2b45" });
    for (let i = 0; i < 6; i++) for (const y of [0.8, 1.16]) s.add(G.box(0.05), { at: [(i - 2.5) * 0.37, y, 4], scale: [0.33, 0.32, 0.05], color: "#ffffff" });
    // Every channel in town brought its own microphone, each with its colored cube.
    const channels = ["#19d4cf", "#ffb01f", "#ff2b45", "#8a5cff", "#6df0b0", "#ff7d14", "#6fc3ff"];
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.46 + (i % 2) * 0.1, back = (i % 2) * 0.16;
      s.add(G.rod(), { at: [x, 2.3, 3.3 - back], rot: [-18 + (i % 3) * 5, 0, -x * 9], scale: [0.07, 0.8, 0.07], color: ink });
      s.add(G.box(0.03), { at: [x * 0.88, 2.62, 3.17 - back], rot: [-18, 0, -x * 9], scale: [0.27, 0.24, 0.27], color: channels[i]! });
      s.add(G.ball(14), { at: [x * 0.86, 2.88, 3.1 - back], scale: [0.3, 0.36, 0.3], color: "#3c2a6b" });
    }
    for (const x of [-3.5, -3.1, 3.3]) {
      s.add(G.rod(0.5, 0.5), { at: [x, 2.22, 3.2], scale: [0.2, 0.46, 0.2], color: "#6fc3ff", gloss: 0.6 });
      s.add(G.rod(0.5, 0.5), { at: [x, 2.49, 3.2], scale: [0.1, 0.1, 0.1], color: "#ffffff" });
    }
    s.add(G.box(0.03), { at: [2.6, 2.03, 3.3], rot: [0, 14, 0], scale: [0.9, 0.06, 0.6], color: steel, metal: 1 });
    this.root.add(s.build(sharedMatter));
    this.root.visible = false;
  }

  junk(id: BossId): Group {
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
