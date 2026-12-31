import { useEffect, useState } from "react";
import { LEVELS, savedLevel, saveLevel } from "../engine/duel/level";

interface Props {
  onTrain(): void;
  onBot(): void;
  onBook(): void;
  onBack(): void;
}
const TELLS = { easy: "Slow, and misses a lot", normal: "Rolls, parries and uses combos", hard: "Talks fast and answers your megas" } as const;

/** Alone, but with the rules of a real match: against a dummy, or against the bot. */
export function Practice({ onTrain, onBot, onBook, onBack }: Props) {
  const [level, setLevel] = useState(savedLevel);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);
  return (
    <section className="card lobby practice" aria-labelledby="practice-title">
      <h2 id="practice-title">Practice</h2>
      <button className="btn btn-main" onClick={onTrain}>
        Training
        <small>A dummy that stands still. Free words, no limits</small>
      </button>
      <button className="btn" onClick={onBot}>
        Fight the bot
        <small>{TELLS[level]}</small>
      </button>
      <div className="levels" role="group" aria-label="How strong the bot is">
        {LEVELS.map((l) => (
          <button key={l} type="button" className="chip" aria-pressed={l === level} onClick={() => (saveLevel(l), setLevel(l))}>{l}</button>
        ))}
      </div>
      <p className="card-links"><button onClick={onBook}>Attack book</button><button onClick={onBack}>Back</button></p>
    </section>
  );
}
