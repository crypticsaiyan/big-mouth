import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { me } from "../net/backend";
import { DECLINED } from "../net/duelLine";
import { LEVELS, savedLevel, saveLevel } from "../engine/duel/level";
import { PATIENCE, type Lobby as State } from "./useDuel";

interface Props {
  lobby: State;
  onBot(): void;
  onNext(): void;
  onCancel(): void;
}

/** Between "Fight a player" and the first bell. Nobody waits long: after a few seconds the practice bot takes the empty seat. */
export function Lobby({ lobby, onBot, onNext, onCancel }: Props) {
  const [waited, setWaited] = useState(0);
  const [copied, setCopied] = useState(false);
  const [level, setLevel] = useState(savedLevel);
  const { kind, code, error, previous } = lobby;
  const replies = useQuery(api.signals.inbox, previous ? { duelId: previous, me } : "skip");
  const declined = replies?.some((letter) => letter.data === DECLINED);
  const link = `${location.origin}/duel/${code}`;
  const open = code !== "" && !error, alone = kind === "bot" || kind === "train";

  useEffect(() => {
    if (!open) return;
    setWaited(0);
    const t = setInterval(() => setWaited((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [open, code]);
  const left = PATIENCE - waited;
  useEffect(() => {
    if (kind === "find" && open && left <= 0) onBot();
    // Only when the time is up, not when the callback changes.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, open, left <= 0]);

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
      ) : kind === "host" ? (
        <>
          <h2>Bring a friend</h2>
          <p className="card-sub">Send this link. The fight starts when they open it.</p>
          <p className="lobby-link">{code ? link.replace(/^https?:\/\//, "") : "Opening the arena..."}</p>
        </>
      ) : (
        <>
          <h2>{kind === "join" ? "Stepping into the ring" : kind === "again" ? "Rematch" : kind === "train" ? "Training" : kind === "bot" ? "Practice fight" : "Looking for a player"}</h2>
          <p className="card-sub">{kind === "train" ? "Somebody carries the dummy into the ring." : kind === "bot" ? "The practice bot is putting its gloves on." : kind === "join" ? "Your friend is waiting." : kind === "again" ? "Waiting for the other one to agree." : left > 0 ? `A practice bot steps in after ${left} seconds.` : "Nobody around. The practice bot is putting its gloves on."}</p>
          {kind === "find" && <i className="lobby-wait" style={{ animationDuration: `${PATIENCE}s` }} key={code} aria-hidden="true" />}
        </>
      )}
      {kind !== "join" && !alone && open && (
        <div className="levels" role="group" aria-label="How strong the bot is">
          <span>Bot</span>
          {LEVELS.map((l) => (
            <button key={l} type="button" className="chip" aria-pressed={l === level} onClick={() => (saveLevel(l), setLevel(l))}>{l}</button>
          ))}
        </div>
      )}
      <div className="row">
        {declined && <button className="btn btn-main" onClick={onNext}>Next player</button>}
        {kind === "host" && open && <button className="btn btn-main" onClick={() => void share()}>{copied ? "Link copied" : "Copy the link"}</button>}
        {kind !== "join" && !alone && open && <button className="btn" onClick={onBot}>Fight the bot</button>}
        <button className="btn" onClick={onCancel}>{error ? "Back" : "Cancel"}</button>
      </div>
    </section>
  );
}
