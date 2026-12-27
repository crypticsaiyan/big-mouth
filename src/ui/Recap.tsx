import { BOSSES } from "../../shared/bosses";
import type { Hud } from "../engine/state";

/** What you said, in order, and how much it hurt. */
export function Recap({ hud, nextLabel, onNext, onInterview }: { hud: Hud; nextLabel: string; onNext(): void; onInterview(): void }) {
  const said = hud.used.filter((u) => u.bossId === hud.bossId);
  const top = Math.max(1, ...said.filter((u) => !u.final).map((u) => u.damage));
  const firsts = said.filter((u) => u.worldFirst).length;
  return (
    <section className="card recap" aria-label="Recap">
      <h2>{BOSSES[hud.bossId].name} shuts up</h2>
      <p className="card-sub">Defeated by {said.length} {said.length === 1 ? "idea" : "different ideas"}{firsts > 0 && <>. <b>{firsts} never said before by anyone</b></>}.</p>
      <ol>
        {said.slice(-7).map((u, i) => (
          <li key={u.key} style={{ animationDelay: `${0.15 + i * 0.12}s` }} className={u.final ? "is-final" : ""}>
            <span>{u.name}{u.worldFirst && <em>World first</em>}</span>
            <i style={{ width: `${u.final ? 100 : Math.max(6, (u.damage / top) * 88)}%` }} />
            <b>{u.final ? "Fatal" : u.damage}</b>
          </li>
        ))}
      </ol>
      <button className="btn btn-main" onClick={onNext} autoFocus>{nextLabel}</button>
      <p className="card-links"><button onClick={onInterview}>Hear the boss complain</button></p>
    </section>
  );
}

/** Zero health is not the end of the show, just an embarrassing moment in it. */
export function Lost({ onUp, onQuit }: { onUp(): void; onQuit(): void }) {
  return (
    <section className="card lost" aria-label="Knocked down">
      <h2>You are speechless</h2>
      <p className="card-sub">Get back up. The boss has caught its breath, and everything you said stays spent.</p>
      <div className="row">
        <button className="btn btn-main" onClick={onUp} autoFocus>Get up</button>
        <button className="btn" onClick={onQuit}>Walk away</button>
      </div>
    </section>
  );
}
