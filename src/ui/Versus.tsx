import { GOAL } from "../../shared/duel";
import type { DuelHud, HudStore } from "../engine/state";
import { Bar, Boosts, Hype, Meters, type Plates } from "./Hud";

/** One light per knockout still needed, lit from the left. */
function Knockouts({ won }: { won: number }) {
  return (
    <span className="kos" aria-label={`${won} of ${GOAL} knockouts`}>
      {Array.from({ length: GOAL }, (_, i) => <i key={i} className={i < won ? "on" : ""} />)}
    </span>
  );
}

/** Two people with the same bars, mirrored, and one list of words that are gone for both. */
export function Versus({ hud, store, duel, nickname }: { hud: Plates; store: HudStore; duel: DuelHud; nickname: string }) {
  const { rival, spent } = duel;
  const waiting = hud.phase === "final" && duel.won === false && !spent.some((w) => w.final);
  return (
    <>
      <div className="plate plate-you">
        <Hype fever={hud.hype} shut={hud.shut} label="Your hype" face={hud.face} />
        <span className="plate-name">{nickname}{!duel.training && <Knockouts won={duel.mine} />}</span>
        <Bar value={hud.hp} max={100} side="you" label="Your health" />
        <Meters store={store} />
        <Boosts chips={hud.boosts} edge={hud.edge} ails={hud.ails} mine />
        {spent.length > 0 && !duel.training && (
          <aside className="spent" aria-label="Used words">
            <h2>Gone for both</h2>
            <ul>
              {spent.slice(-6).reverse().map((w, i) => (
                <li key={w.key} className={`${w.mine ? "said-you" : "said-rival"} ${hud.caught === w.key ? "caught" : i === 0 ? "just" : ""}`}><s>{w.name}</s></li>
              ))}
            </ul>
            {spent.length > 6 && <p>and {spent.length - 6} more</p>}
          </aside>
        )}
      </div>
      <div className="plate plate-rival">
        <Hype fever={hud.rivalHype} label={`Hype of ${rival.name}`} face={rival.face} />
        <span className="plate-name">{!duel.training && <Knockouts won={rival.kos} />}{rival.name}</span>
        <Bar value={hud.bossHp} max={hud.bossHpMax} side="you" label={`Health of ${rival.name}`} />
        <Meters store={store} rival={rival.name} />
        <Boosts chips={hud.rivalBoosts} ails={hud.rivalAils} />
      </div>
      {hud.timeLeft !== null ? <div className={`clock ${hud.timeLeft <= 10 ? "clock-hot" : ""}`}>{hud.timeLeft}</div> : <div className="clock clock-round">{duel.training ? "Training" : <>Round<b>{duel.round}</b></>}</div>}
      {duel.count > 0 && duel.count <= 3 && hud.phase === "intro" && <div className="count" key={duel.count}>{duel.count}</div>}
      {waiting && <p className="speechless">{rival.name} is thinking of the last word...</p>}
    </>
  );
}

interface CardProps {
  duel: DuelHud;
  onNext(): void;
  onRematch(): void;
  onTitle(): void;
  onAsk(): void;
}

/** After the match: who won, and the words that did it. */
export function DuelCard({ duel, onNext, onRematch, onTitle, onAsk }: CardProps) {
  const { rival, spent, won, walkover, disputed, lastWord } = duel;
  const best = [...spent].filter((w) => w.hurt > 0 && !w.final).sort((a, b) => b.hurt - a.hurt).slice(0, 5);
  const top = Math.max(1, best[0]?.hurt ?? 1);
  return (
    <section className="card recap" aria-label="Result">
      <h2 className={`verdict ${won ? "" : "verdict-lost"}`}>{disputed ? "No contest" : won ? "Victory" : "Defeat"}</h2>
      {disputed ? <p className="card-sub">The two browsers disagree about too many hits, so nobody wins this one.</p> : <p className="card-sub">{walkover && (won ? `${rival.name} ran away. ` : "You left the ring. ")}{won ? !walkover && "You win " : `${rival.name} wins `}{won ? `${duel.mine} to ${rival.kos}` : `${rival.kos} to ${duel.mine}`}{lastWord && <>. The last word was <b>{lastWord}</b></>}.</p>}
      {best.length > 0 && (
        <ol>
          {best.map((w, i) => (
            <li key={w.key} style={{ animationDelay: `${0.15 + i * 0.12}s` }} className={w.mine ? "" : "is-rival"}>
              <span>{w.name}<em>{w.mine ? "you" : rival.name}{w.worldFirst && ", world first"}</em></span>
              <i style={{ width: `${Math.max(6, (w.hurt / top) * 88)}%` }} />
              <b>{w.hurt}</b>
            </li>
          ))}
        </ol>
      )}
      {duel.rematch && !walkover && <p className="card-sub" role="status"><b>{rival.name}</b> wants a rematch.</p>}
      <div className="row">
        {!walkover && <button className="btn btn-main" onClick={onRematch}>Rematch</button>}
        <button className={`btn ${walkover ? "btn-main" : ""}`} onClick={onNext}>Next player</button>
      </div>
      <p className="card-links"><button data-go="ask" onClick={onAsk}>Request a move</button><button onClick={onTitle}>Back to the title</button></p>
    </section>
  );
}
