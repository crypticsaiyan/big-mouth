import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { PICTURES, type Picture } from "../engine/gfx/pace";
import { convex, me } from "../net/backend";
import { allowDirect, directAllowed } from "../net/peer";
import { remembered } from "../net/useRun";

export interface Choices {
  muted: boolean;
  onMute(): void;
  picture: Picture;
  onPicture(picture: Picture): void;
  full: { can: boolean; on: boolean; toggle(): void };
}

// A click leaves no focus behind, or Enter and Space would press it again instead of speaking and jumping.
export const quiet = { onPointerDown: (e: React.PointerEvent) => e.preventDefault() };

function Switch({ label, on, onFlip }: { label: string; on: boolean; onFlip(): void }) {
  return <button type="button" className="option" role="switch" aria-checked={on} {...quiet} onClick={onFlip}>{label}<i /></button>;
}

/** What a player can set at any time, on the title and in the middle of a fight. */
export function Options({ muted, onMute, picture, onPicture, full }: Choices) {
  return (
    <>
      <Switch label="Sound" on={!muted} onFlip={onMute} />
      {full.can && <Switch label="Full screen" on={full.on} onFlip={full.toggle} />}
      <div className="option" role="group" aria-label="Picture quality">
        Picture
        <span className="pick">
          {PICTURES.map((p) => <button key={p} type="button" {...quiet} onClick={() => onPicture(p)} aria-pressed={p === picture}>{p}</button>)}
        </span>
      </div>
    </>
  );
}

/** Bosses remember earlier fights. Whoever does not like that is a stranger again after one click. */
function Forget() {
  const [state, setState] = useState<"known" | "busy" | "gone" | "failed">("known");
  const forget = () => {
    setState("busy");
    void convex.action(api.tapes.forget, { me }).then((ok) => setState(ok ? "gone" : "failed"), () => setState("failed"));
  };
  return (
    <div className="option" role="status">
      <p>Boss memory<small>{state === "gone" ? "The bosses have forgotten you." : state === "failed" ? "That did not work. Please try again." : "They remember your attacks, not your name."}</small></p>
      {state !== "gone" && <button type="button" className="chip" onClick={forget} disabled={state === "busy"}>Forget me</button>}
    </div>
  );
}

export function Settings({ onMic, onBack, ...choices }: Choices & { onMic(): void; onBack(): void }) {
  const [direct, setDirect] = useState(directAllowed);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);
  return (
    <section className="card settings" aria-labelledby="settings-title">
      <h2 id="settings-title">Settings</h2>
      <div className="card-body">
        <Options {...choices} />
        <button type="button" className="option" role="switch" aria-checked={direct} aria-label="Direct connection"
          aria-describedby="direct-help" {...quiet} onClick={() => { allowDirect(!direct); setDirect(!direct); }}>
          <span>Direct connection<small id="direct-help">Faster movement, but your rival can see your IP address.</small></span>
          <i />
        </button>
        <div className="option">
          <p>Microphone<small>Test it, or choose another one.</small></p>
          <button type="button" className="chip" data-go="ears" onClick={onMic}>Test</button>
        </div>
        {remembered() && <Forget />}
      </div>
      <div className="row"><button className="btn btn-main" onClick={onBack} autoFocus>Done</button></div>
    </section>
  );
}
