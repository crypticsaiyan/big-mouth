import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { me } from "../net/backend";
import { DECLINED } from "../net/duelLine";
import { RUMBLE } from "../../shared/rumble";
import { PATIENCE, type Lobby as State } from "./useDuel";

interface Props {
  lobby: State;
  onNext(): void;
  onCancel(): void;
}

/** The server sets the bell. A late arrival sees the same time left as everybody else. */
function Seats({ crew = [], startsAt }: Pick<State, "crew" | "startsAt">) {
  const [now, setNow] = useState(Date.now);
  const left = startsAt == null ? null : Math.max(0, startsAt - now);
  const full = crew.length === RUMBLE.seats;
  useEffect(() => {
    if (startsAt == null || full) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [startsAt, full]);
  return (
    <>
      <h2>Royal Rumble</h2>
      <ul className="rumble-seats" aria-label="Places in the ring">
        {Array.from({ length: RUMBLE.seats }, (_, i) => (
          <li key={i} className={crew[i] ? "" : "empty"}><b>{i + 1}</b><span>{crew[i] ?? "Open"}</span></li>
        ))}
      </ul>
      <p className="card-sub">{full || left === 0 ? "Get ready!" : left === null ? "Opening the ring..." : `Bots take the empty places in ${Math.ceil(left / 1000)} s`}</p>
      <i className="lobby-wait rumble-wait" style={{ "--wait": full ? 1 : Math.max(0, 1 - (left ?? RUMBLE.waitMs) / RUMBLE.waitMs) } as React.CSSProperties} aria-hidden="true" />
    </>
  );
}

export function Lobby({ lobby, onNext, onCancel }: Props) {
  const [copied, setCopied] = useState(false);
  const { kind, code, error, previous } = lobby;
  const replies = useQuery(api.signals.inbox, previous ? { duelId: previous, me } : "skip");
  const declined = replies?.some((letter) => letter.data === DECLINED);
  const link = `${location.origin}/duel/${code}`;
  const open = code !== "" && !error;

  const share = async () => {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Big Mouth", text: "Say any attack and it happens. Come and fight me.", url: link });
      else await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Closing the share sheet is not an error.
    }
  };

  return (
    <section className="card lobby" aria-label="Finding an opponent" aria-live="polite">
      {error ? (
        <>
          <h2>No fight here</h2>
          <p className="card-sub">{error}</p>
        </>
      ) : declined ? (
        <>
          <h2>Rematch</h2>
          <p className="card-sub">Your rival moved on.</p>
        </>
      ) : kind === "rumble" ? (
        <Seats crew={lobby.crew} startsAt={lobby.startsAt} />
      ) : kind === "host" ? (
        <>
          <h2>Bring a friend</h2>
          <p className="card-sub">Send this link. The fight starts when they open it.</p>
          <p className="lobby-link">{code ? link.replace(/^https?:\/\//, "") : "Opening the arena..."}</p>
        </>
      ) : (
        <>
          <h2>{kind === "join" ? "Stepping into the ring" : kind === "again" ? "Rematch" : kind === "train" ? "Training" : kind === "bot" ? "Practice fight" : "Looking for a player"}</h2>
          <p className="card-sub">{kind === "train" ? "Somebody carries the dummy into the ring." : kind === "bot" ? "The practice bot is putting its gloves on." : kind === "join" ? "Your friend is waiting." : kind === "again" ? "Waiting for the other one to agree." : `If nobody comes, a bot steps in after ${PATIENCE} seconds.`}</p>
          {kind === "find" && open && <i className="lobby-wait" style={{ animationDuration: `${PATIENCE}s` }} key={code} aria-hidden="true" />}
        </>
      )}
      <div className="row">
        {(declined || (error && kind === "rumble")) && <button className="btn btn-main" onClick={onNext}>{declined ? "Next player" : "Try again"}</button>}
        {kind === "host" && open && <button className="btn btn-main" onClick={() => void share()}>{copied ? "Link copied" : "Copy the link"}</button>}
        <button className="btn" onClick={onCancel}>{error ? "Back" : "Cancel"}</button>
      </div>
    </section>
  );
}
