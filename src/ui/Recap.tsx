import { BOSSES } from "../../shared/bosses";
import type { Hud } from "../engine/state";

/** What you said, in order, and how much it hurt. */
export function Recap({ hud, onNext }: { hud: Pick<Hud, "used" | "bossId">; onNext(): void }) {
  const said = hud.used;
  const top = Math.max(1, ...said.filter((u) => !u.final).map((u) => u.damage));
  const firsts = said.filter((u) => u.worldFirst).length;
  return (
    <section className="card recap" aria-label="Recap">
      <h2 className="verdict">Victory</h2>
      <p className="card-sub">{BOSSES[hud.bossId].name} shuts up, defeated by {said.length} {said.length === 1 ? "idea" : "different ideas"}{firsts > 0 && <>. <b>{firsts} never said before by anyone</b></>}.</p>
      <ol>
        {said.slice(-7).map((u, i) => (
          <li key={u.key} style={{ animationDelay: `${0.15 + i * 0.12}s` }} className={u.final ? "is-final" : ""}>
            <span>{u.name}{u.worldFirst && <em>World first</em>}</span>
            <i style={{ width: `${u.final ? 100 : Math.max(6, (u.damage / top) * 88)}%` }} />
            <b>{u.final ? "Fatal" : u.damage}</b>
          </li>
        ))}
      </ol>
      <button className="btn btn-main" onClick={onNext} autoFocus>Finish</button>
    </section>
  );
}

/** Zero health is the end. The next try starts from the beginning. */
export function Lost({ hud, onAgain, onOther, onQuit }: { hud: Pick<Hud, "bossId" | "bossHp" | "bossHpMax">; onAgain(): void; onOther(): void; onQuit(): void }) {
  return (
    <section className="card lost" aria-label="Knocked down">
      <h2 className="verdict verdict-lost">Speechless</h2>
      <p className="card-sub">{BOSSES[hud.bossId].name} wins, with {Math.max(1, Math.round((hud.bossHp / hud.bossHpMax) * 100))}% of its health left. Nobody gets up from this one.</p>
      <div className="row">
        <button className="btn btn-main" onClick={onAgain} autoFocus>Try again</button>
        <button className="btn" onClick={onOther}>Another boss</button>
      </div>
      <p className="card-links"><button onClick={onQuit}>Back to the title</button></p>
    </section>
  );
}
