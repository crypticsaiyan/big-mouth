import { useEffect, useState, type CSSProperties } from "react";
import { BACKS, DYES, HATS, PIECE_NAMES, randomOutfit, SETS, TONES, type Outfit, type SetId } from "../../shared/outfit";
import { dyedSwatch } from "../engine/looks/blocks/figure/swatches";
import type { Game } from "../engine/game";
import { look, type LookId } from "../engine/looks/look";
import { saveOutfit, savedOutfit } from "../net/closet";

type Part = "head" | "top" | "legs";
type Hue = readonly [hue: number, saturation: number, lightness: number];

/** The main color of each set, so a dye can be shown before it is worn. */
const TOON: Record<SetId, Hue> = {
  loudmouth: [28, 95, 54], agent: [48, 95, 56], popstar: [322, 85, 60], grandma: [268, 48, 62], shark: [208, 62, 54], robot: [186, 45, 58],
};
/** Looks with a single painted costume have their own colors. */
const PAINTED: Partial<Record<LookId, Record<Part, Hue>>> = {
  anime: { head: [26, 95, 54], top: [250, 34, 30], legs: [250, 34, 24] },
  legend: { head: [30, 24, 30], top: [24, 34, 28], legs: [28, 28, 34] },
};
const dyed = ([h, s, l]: Hue, dye: number) =>
  `hsl(${Math.round(h + DYES[dye]! * 360) % 360} ${s}% ${l}%)`;

const PARTS: { part: Part; label: string; dye: `${Part}Dye` }[] = [
  { part: "head", label: "Head", dye: "headDye" },
  { part: "top", label: "Top", dye: "topDye" },
  { part: "legs", label: "Legs", dye: "legsDye" },
];

/** The dressing room: every click is worn at once by the hero on the stage. */
export function Closet({ game, onDone }: { game: Game; onDone(): void }) {
  const [outfit, setOutfit] = useState(savedOutfit);

  const wear = (next: Outfit) => {
    setOutfit(next);
    saveOutfit(next);
    void game.dress(next);
  };

  useEffect(() => {
    game.fitting(true);
    const { canvas } = game.stage;
    let from: number | null = null;
    const down = (e: PointerEvent) => {
      from = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (from === null) return;
      game.turn((e.clientX - from) * 0.011);
      from = e.clientX;
    };
    const up = () => (from = null);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      game.fitting(false);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [game]);

  return (
    <>
      <section className="closet" aria-label="Dressing room">
        <h2>Dressing room</h2>
        {/* On a phone only this part scrolls, so "Done" stays in sight. */}
        <div className="closet-body">
          {PARTS.map(({ part, label, dye }) => (
            <div key={part}>
              {look.sets && <Piece label={label} list={SETS} value={outfit[part]} onPick={(v) => wear({ ...outfit, [part]: v })} />}
              <Swatches label={`${label} color`} name={look.sets ? "" : label} colors={DYES.map((_, i) => look.id === "blocks" ? dyedSwatch(outfit[part], part, i) : dyed(PAINTED[look.id]?.[part] ?? TOON[outfit[part]], i))} value={outfit[dye]} onPick={(i) => wear({ ...outfit, [dye]: i })} />
            </div>
          ))}
          <Piece label="Hat" list={HATS} value={outfit.hat} onPick={(hat) => wear({ ...outfit, hat })} />
          <Piece label="Back" list={BACKS} value={outfit.back} onPick={(back) => wear({ ...outfit, back })} />
          {look.id !== "legend" && <Swatches label="Skin color" name="Skin" colors={TONES} value={outfit.tone} onPick={(tone) => wear({ ...outfit, tone })} />}
        </div>
        <div className="row">
          <button className="btn btn-main" onClick={onDone}>Done</button>
          <button className="btn" onClick={() => wear(randomOutfit())}>Surprise me</button>
        </div>
      </section>
      <p className="turn-hint"><span>Drag to turn around</span></p>
    </>
  );
}

function Piece<T extends keyof typeof PIECE_NAMES>({ label, list, value, onPick }: { label: string; list: readonly T[]; value: T; onPick(v: T): void }) {
  const step = (by: number) => onPick(list[(list.indexOf(value) + by + list.length) % list.length]!);
  return (
    <div className="piece" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" onClick={() => step(-1)} aria-label={`Previous ${label.toLowerCase()}`}>{"\u2039"}</button>
      <b aria-live="polite">{PIECE_NAMES[value]}</b>
      <button type="button" onClick={() => step(1)} aria-label={`Next ${label.toLowerCase()}`}>{"\u203a"}</button>
    </div>
  );
}

function Swatches({ label, name, colors, value, onPick }: { label: string; name: string; colors: readonly string[]; value: number; onPick(i: number): void }) {
  return (
    <div className={`swatches ${name ? "swatches-named" : ""}`} role="radiogroup" aria-label={label}>
      {name && <span>{name}</span>}
      {colors.map((c, i) => (
        <button key={c} type="button" role="radio" aria-checked={i === value} aria-label={`${label} ${i + 1}`} style={{ "--c": c } as CSSProperties} onClick={() => onPick(i)}><i /></button>
      ))}
    </div>
  );
}
