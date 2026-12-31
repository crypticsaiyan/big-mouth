import { useState } from "react";
import type { Hud } from "../engine/state";

interface Props {
  hud: Pick<Hud, "used" | "mode">;
  onAgain(): void;
  onFull(): void;
  onTitle(): void;
}

/** End of the show: your whole vocabulary on one card, ready to brag with. */
export function Finale({ hud, onAgain, onFull, onTitle }: Props) {
  const [copied, setCopied] = useState(false);
  const trial = hud.mode === "trial";
  const best = [...hud.used].filter((u) => !u.final).sort((a, b) => b.damage - a.damage)[0];
  const firsts = hud.used.filter((u) => u.worldFirst);
  const finals = hud.used.filter((u) => u.final);
  const brag = `I beat ${trial ? "Sir Rustalot" : "Big Mouth"} with ${hud.used.slice(-4).map((u) => u.name.toLowerCase()).join(", ")}. Say any attack, but only once: ${location.origin}`;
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
    <section className="card finale" aria-label="End of the show">
      <h2 className="verdict">{trial ? "One down" : "The biggest mouth"}</h2>
      <p className="card-sub">{trial ? "Two bosses are still talking down the street. One of them has been studying you." : "Three bosses. Not one repeated word."}</p>
      <dl>
        <div><dt>Ideas used</dt><dd>{hud.used.length}</dd></div>
        <div><dt>World firsts</dt><dd>{firsts.length}</dd></div>
        <div><dt>Hardest hit</dt><dd className="word">{best ? `${best.name}, ${best.damage}` : "None"}</dd></div>
        <div><dt>{finals.length > 1 ? "Final words" : "Final word"}</dt><dd className="word">{finals.map((u) => u.name).join(", ")}</dd></div>
      </dl>
      <div className="row">
        <button className="btn btn-main" onClick={trial ? onFull : onAgain}>{trial ? "Full show" : "Again"}</button>
        {trial && <button className="btn" onClick={onAgain}>Again</button>}
        <button className="btn" onClick={() => void share()}>{copied ? "Copied" : "Brag"}</button>
      </div>
      <p className="card-links"><button onClick={onTitle}>Back to the title</button></p>
    </section>
  );
}
