import type { CSSProperties } from "react";
import { look } from "../engine/looks/look";
import type { Hud } from "../engine/state";
import { savedOutfit } from "../net/closet";
import { FIRST_OUTFIT } from "../../shared/outfit";

/** The anime hero has a painted close-up, as long as the player has not changed the head. */
const ownFace = () => {
  const o = savedOutfit();
  return look.id === "anime" && o.hat === "none" && o.headDye === 0 && o.tone === FIRST_OUTFIT.tone;
};

/** The largest lettering, in vw, that keeps every line of the shout under the strip and inside the picture. */
function fit(words: string[]): number {
  const room = (window.innerHeight / window.innerWidth) * 58;
  const longest = Math.max(...words.map((w) => w.length), 5);
  let size = Math.min(17, 92 / longest);
  for (; size > 5; size -= 0.5) {
    let lines = 1, wide = 0;
    for (const w of words) {
      const width = w.length * 0.8 * size;
      if (wide && wide + width + size * 0.42 > 92) { lines++; wide = 0; }
      wide += width + (wide ? size * 0.42 : 0);
    }
    if (lines * size * 0.94 <= room) break;
  }
  return size;
}

/**
 * Lettering laid over the picture, the way a drawn film does it. "call" is the shout: a slanted strip with the hero's
 * eyes and the name of the attack stamped under it. "place" names the world that has just opened.
 */
export function Cut({ cut, face }: { cut: Hud["cut"]; face: string | null }) {
  if (!cut) return null;
  const words = cut.big.toUpperCase().split(" ");
  const style = { "--tone": cut.tone, "--line": `${(100 / Math.max(cut.big.length, 8)).toFixed(2)}vw`, "--fit": `${fit(words).toFixed(2)}vw` } as CSSProperties;
  return (
    <div className={`cut cut-${cut.kind}`} key={cut.id} style={style} aria-hidden="true">
      {cut.kind === "call" && (
        <div className="cut-strip">
          <i className="cut-rush" />
          <img src={cut.face !== undefined ? (cut.face ?? "") : ownFace() ? "/art/eyes.webp" : (face ?? "")} alt="" />
        </div>
      )}
      <p className="cut-words">
        {cut.small && <small>{cut.small}</small>}
        {words.map((w, i) => <b key={i} style={{ "--i": i } as CSSProperties}>{w}</b>)}
      </p>
    </div>
  );
}
