import { memo } from "react";
import { ordinal, RUMBLE } from "../../shared/rumble";
import type { Contender, DuelHud, RumbleHud } from "../engine/state";
import { BestWords } from "./BestWords";
import { Icon } from "./Icon";

function Face({ player }: { player: Contender }) {
  return <span className="rumble-face">{player.face ? <img src={player.face} alt="" /> : player.name.slice(0, 1)}</span>;
}

/** Keep the seats in the same order while the fight goes on, so a glance finds the right face. */
export const Standings = memo(function Standings({ rumble }: { rumble: RumbleHud }) {
  return (
    <ul className="standings" aria-label="Royal Rumble standings">
      {rumble.all.map((p) => {
        const out = p.place !== null && p.place > 1;
        return (
          <li key={p.seat} className={`${p.me ? "is-me" : p.focus ? "is-target" : ""} ${out ? "is-out" : ""}`}>
            <Face player={p} />
            <span className="rumble-name">
              <span>{p.name}</span>
              <i aria-label={`${p.hp} health`}><i style={{ transform: `scaleX(${p.hp / 100})` }} /></i>
            </span>
            {p.place ? <strong>{ordinal(p.place)}</strong> : p.focus && <strong aria-label="Target"><Icon name="aim" /></strong>}
            <b aria-label={`${p.kos} knockouts`}>{p.kos} <small>KO</small></b>
          </li>
        );
      })}
    </ul>
  );
});

interface Props {
  rumble: RumbleHud;
  onNext(): void;
  onTitle(): void;
}

const placeOf = ({ place }: RumbleHud) => place === null ? "Royal Rumble" : `${ordinal(place)} of ${RUMBLE.seats}`;

export function Watch({ rumble, onNext, onTitle }: Props) {
  return (
    <section className="rumble-watch" aria-label="Watching the rumble">
      <div>
        <h2>You are out. <b>{placeOf(rumble)}</b></h2>
        {rumble.by && <p>{rumble.by} knocked you out.</p>}
      </div>
      <div className="row">
        <button className="btn btn-main" onClick={onNext}>Next rumble</button>
        <button className="btn" onClick={onTitle}>Back to the title</button>
      </div>
    </section>
  );
}

export function RumbleCard({ rumble, spent, onNext, onTitle, onAsk }: Props & { spent: DuelHud["spent"]; onAsk(): void }) {
  const finish = [...rumble.all].sort((a, b) => (a.place ?? Infinity) - (b.place ?? Infinity));
  return (
    <section className="card recap rumble-result" aria-label="Result">
      <h2 className="verdict">{rumble.place === 1 ? "Victory" : placeOf(rumble)}</h2>
      <div className="card-body">
        <div>
          <h3>Royal Rumble</h3>
          <ol className="places">
            {finish.map((p) => (
              <li key={p.seat} className={p.me ? "is-me" : ""}>
                <strong>{p.place && ordinal(p.place)}</strong>
                <Face player={p} />
                <span>{p.name}</span>
                {p.me && <em>you</em>}
                <b>{p.kos} KO</b>
              </li>
            ))}
          </ol>
        </div>
        <BestWords spent={spent} />
      </div>
      <div className="row">
        <button className="btn btn-main" onClick={onNext}>Next rumble</button>
        <button className="btn" onClick={onTitle}>Back to the title</button>
      </div>
      <p className="card-links"><button data-go="ask" onClick={onAsk}>Request a move</button></p>
    </section>
  );
}
