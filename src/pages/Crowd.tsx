import usePresence from "@convex-dev/presence/react";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { BOSSES } from "../../shared/bosses";
import { me, savedNickname } from "../net/backend";

const REPLIES = {
  thrown: "Thrown! Hope they catch it.",
  spent: "Already used. Every idea works once.",
  refused: "Not that one.",
  "slow down": "Breathe. Then yell.",
  gone: "This crowd went home.",
} as const;

/** A seat in the crowd, made for one thumb. You watch the fight as a live feed and yell weapons at the fighter. */
export default function Crowd({ code }: { code: string }) {
  if (!/^[a-z]{4}$/i.test(code)) return <Door />;
  return <Seat code={code.toUpperCase()} />;
}

function Door() {
  const [code, setCode] = useState("");
  return (
    <main className="page door">
      <a className="logo" href="/">Big <span>Mouth</span></a>
      <h1>Join the crowd</h1>
      <p>Type the four letters from the fighter's screen.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (code.length === 4) location.href = `/crowd/${code}`; }}>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} placeholder="WXYZ" aria-label="Crowd code" autoFocus autoComplete="off" />
        <button className="btn btn-main" disabled={code.length < 4}>Get in</button>
      </form>
    </main>
  );
}

function Seat({ code }: { code: string }) {
  const room = useQuery(api.crowd.view, { code });
  const shout = useMutation(api.crowd.shout);
  const [seat] = useState(() => crypto.randomUUID());
  const crowd = usePresence(api.presence, code, seat) ?? [];
  const [nickname, setNickname] = useState(savedNickname);
  const [text, setText] = useState("");
  const [reply, setReply] = useState("");

  if (room === undefined) return <main className="page door"><p>Finding your seat...</p></main>;
  if (room === null) return <main className="page door"><h1>Nobody here</h1><p>That crowd is gone. Ask for a new link.</p><a className="btn" href="/">Start your own fight</a></main>;

  const against = room.rival ?? BOSSES[room.bossId].name;
  const yell = async () => {
    const said = text.trim();
    if (said.length < 2) return;
    setText("");
    setReply(REPLIES[await shout({ code, me, nickname, text: said }).catch(() => "slow down" as const)]);
    navigator.vibrate?.(30);
  };
  return (
    <main className="page seat">
      <header>
        <a className="logo" href="/">Big <span>Mouth</span></a>
        <span className="chip">{crowd.filter((p) => p.online).length || 1} in the crowd</span>
      </header>
      <div className="versus" data-phase={room.phase}>
        <img src={room.rival ? "/bosses/player.jpg" : `/bosses/${room.bossId}.jpg`} alt="" />
        <div>
          <strong>{room.fighter} vs {against}</strong>
          <Meter label={room.fighter} value={room.health} tone="you" />
          <Meter label={against} value={room.bossHealth} tone="boss" />
        </div>
      </div>
      <ul className="feed" aria-live="polite">
        {room.events.length === 0 && <li className="feed-empty">The fight is about to start.</li>}
        {room.events.map((e) => (
          <li key={e.id} className={`feed-${e.kind}`}>
            {e.kind === "said" && (e.damage === null ? <>{e.by} says <b>{e.text}</b></> : <><b>{e.text}</b> hits for {e.damage}</>)}
            {e.kind === "caught" && <><b>{e.text}</b> from {e.by} hits for {e.damage}</>}
            {e.kind === "repeat" && <>{e.by} said <b>{e.text}</b> again. It came straight back.</>}
            {e.kind === "ko" && <>K.O. by <b>{e.text}</b></>}
            {e.kind === "boss" && <b>{e.text}</b>}
            {e.kind === "lost" && <>{e.by} is on the floor</>}
            {e.kind === "won" && <>{e.by} wins the show</>}
          </li>
        ))}
      </ul>
      <form className="yell" onSubmit={(e) => { e.preventDefault(); void yell(); }}>
        <p role="status">{reply || "Yell an attack. The fighter can catch it."}</p>
        <div className="bubble">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Fireball..." maxLength={44} aria-label="Weapon to yell" autoComplete="off" enterKeyHint="send" />
          <button className="say" disabled={text.trim().length < 2}>Yell</button>
        </div>
        <label className="nick">As <input value={nickname} onChange={(e) => { setNickname(e.target.value.slice(0, 18)); localStorage.setItem("nick", e.target.value.slice(0, 18)); }} aria-label="Nickname" /></label>
      </form>
    </main>
  );
}

function Meter({ label, value, tone }: { label: string; value: number; tone: "you" | "boss" }) {
  return (
    <div className={`bar bar-${tone}`} role="meter" aria-label={`${label} health`} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i className="bar-ghost" style={{ transform: `scaleX(${value})` }} />
      <i className="bar-fill" style={{ transform: `scaleX(${value})` }} />
    </div>
  );
}
