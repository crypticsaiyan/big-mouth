import { useState } from "react";
import { BOSSES } from "../../shared/bosses";
import type { Hud } from "../engine/state";

interface Props {
  hud: Pick<Hud, "used" | "bossId">;
  onAgain(): void;
  onOther(): void;
  onTitle(): void;
}

/** End of a boss fight: your whole vocabulary on one card, ready to brag with. */
export function Finale({ hud, onAgain, onOther, onTitle }: Props) {
  const [copied, setCopied] = useState(false);
  const boss = BOSSES[hud.bossId];
  const best = [...hud.used].filter((u) => !u.final).sort((a, b) => b.damage - a.damage)[0];
  const firsts = hud.used.filter((u) => u.worldFirst);
  const finals = hud.used.filter((u) => u.final);
  const brag = `I beat ${boss.name} with ${hud.used.slice(-4).map((u) => u.name.toLowerCase()).join(", ")}. Say any attack, but only once: ${location.origin}`;
  const share = async () => {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ text: brag });
      else {
        await navigator.clipboard.writeText(brag);
        setCopied(true);
      }
    } catch {
      // Closing the share sheet is not an error.
    }
  };
  return (
    <section className="card finale" aria-label="End of the fight">
      <h2 className="verdict">The biggest mouth</h2>
      <p className="card-sub">{boss.name} has nothing left to say. Two more bosses are still talking down the street.</p>
      <dl>
        <div><dt>Ideas used</dt><dd>{hud.used.length}</dd></div>
        <div><dt>World firsts</dt><dd>{firsts.length}</dd></div>
        <div><dt>Hardest hit</dt><dd className="word">{best ? `${best.name}, ${best.damage}` : "None"}</dd></div>
        <div><dt>{finals.length > 1 ? "Final words" : "Final word"}</dt><dd className="word">{finals.map((u) => u.name).join(", ")}</dd></div>
      </dl>
      <div className="row">
        <button className="btn btn-main" onClick={onOther}>Another boss</button>
        <button className="btn" onClick={onAgain}>Again</button>
        <button className="btn" onClick={() => void share()}>{copied ? "Copied" : "Brag"}</button>
      </div>
      <p className="card-links"><button onClick={onTitle}>Back to the title</button></p>
    </section>
  );
}
