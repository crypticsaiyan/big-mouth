import { useEffect, useState, useSyncExternalStore } from "react";
import { BOSSES } from "../../shared/bosses";
import { MANA } from "../../shared/mana";
import { AFTER, COMBOS, type Reason } from "../../shared/reasons";
import type { Chip } from "../engine/actors/boosted";
import type { Fever, Hud as HudState, HudStore } from "../engine/state";
import { iconOf, onIcons } from "../engine/weapons/armory-icons";
import { useHud } from "./useHud";
import { Versus } from "./Versus";

export function Bar({ value, max, side, label }: { value: number; max: number; side: "you" | "boss"; label?: string }) {
  const k = Math.max(0, Math.min(1, value / max));
  return (
    <div className={`bar bar-${side}`} role="meter" aria-valuenow={Math.round(k * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? (side === "you" ? "Your health" : "Boss health")}>
      <i className="bar-ghost" style={{ transform: `scaleX(${k})` }} />
      <i className="bar-fill" style={{ transform: `scaleX(${k})` }} />
    </div>
  );
}

/** How much the crowd wants a big attack. Full means one of them is unlocked. */
export function Hype({ fever, shut, label }: { fever: Fever; shut?: number; label: string }) {
  const { fill, ready, spent, used } = fever;
  return (
    <div className={`hype ${ready ? "hype-ready" : ""} ${spent ? "hype-spent" : ""}`} role="meter" aria-valuenow={Math.round(fill * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <i style={{ transform: `scaleX(${ready ? 1 : fill})` }} />
      <b>{spent ? "No megas left" : ready ? "Mega ready" : used ? "Second mega" : "Mega"}</b>
      {!!shut && <s key={shut} />}
    </div>
  );
}

const MINE = ["breath", "mana", "dry"] as const, THEIRS = ["rivalBreath", "rivalMana"] as const;

export function Meters({ store, rival }: { store: HudStore; rival?: string }) {
  const hud = useHud(store, rival === undefined ? MINE : THEIRS);
  return (
    <>
      <i className="breath" style={{ transform: `scaleX(${rival === undefined ? hud.breath : hud.rivalBreath})` }} aria-hidden="true" />
      {rival === undefined ? <Mana value={hud.mana} dry={hud.dry} label="Your mana" /> : <Mana value={hud.rivalMana} label={`Mana of ${rival}`} />}
    </>
  );
}

/** What words are paid with. */
export function Mana({ value, label, dry }: { value: number; label: string; dry?: number }) {
  return (
    <div className="mana" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={MANA.full} aria-label={label}>
      <i style={{ transform: `scaleX(${value / MANA.full})` }} />
      <b>{value} mana</b>
      {!!dry && <s key={dry} />}
    </div>
  );
}

/** A big attack counts down. Whoever is about to be hit reads what they can do about it. */
export function Countdown({ charge, solo, answer }: { charge: NonNullable<HudState["charge"]>; solo?: boolean; /** The player could say a big one as well. */ answer?: boolean }) {
  const { name, mine, left, strain, clash } = charge;
  return (
    <div className={`charge ${mine ? "charge-mine" : ""}`} role="alert">
      <b key={left}>{left || "!"}</b>
      <div>
        <strong>{name}</strong>
        <span>{clash ? "Clash! Get ready to hammer Space" : mine ? (solo ? "Do not get hit" : "Protect it: a hard hit breaks it") : answer ? "Hit them to break it, or answer with your mega" : "Hit them to break it, or get ready to dodge"}</span>
        {!clash && <i><u style={{ transform: `scaleX(${1 - strain})` }} /></i>}
      </div>
    </div>
  );
}

/** What hits harder on somebody with this ail. */
const nextOn = (a: Reason) => COMBOS.find((c) => c.on.includes(a))?.next;

/** What makes somebody stronger, and how long it lasts. The bar runs out by itself. */
export function Boosts({ chips, edge, ails = [], mine }: { chips: readonly Chip[]; edge?: boolean; ails?: readonly Reason[]; mine?: boolean }) {
  if (!chips.length && !edge && !ails.length) return null;
  return (
    <ul className="boosts" aria-label="Boosts">
      {edge && <li className="edge">Next word +30%</li>}
      {ails.map((a) => (
        <li key={a} className="ail" style={{ "--c": AFTER[a].color } as React.CSSProperties}>{AFTER[a].title}{mine ? AFTER[a].cure && <small>{AFTER[a].cure}</small> : nextOn(a) && <small>Now: {nextOn(a)}</small>}</li>
      ))}
      {chips.map((c) => (
        <li key={c.id} style={{ "--c": c.color, "--s": `${c.seconds}s` } as React.CSSProperties}>{c.title}<i aria-hidden="true" /></li>
      ))}
    </ul>
  );
}

/** Two big attacks push against each other. The bar is the border between them, and every push is felt. */
function Struggle({ struggle, voice, touch }: { struggle: NonNullable<HudState["struggle"]>; voice: boolean; touch: boolean }) {
  const { mine, theirs, pos, why, left, pushes } = struggle;
  const how = touch ? "tap fast" : <>hammer <kbd>Space</kbd></>;
  return (
    <div className="struggle" role="alert">
      <p key={pushes}>{voice ? <>Scream! And {how}</> : touch ? "Tap fast" : <>Hammer <kbd>Space</kbd></>}</p>
      <div className="tug">
        <i style={{ width: `${8 + pos * 84}%` }} />
        <b>{mine}</b>
        <b>{theirs}</b>
      </div>
      <span>{left} s. {why && `${why}. `}The clearer you win, the more it hurts.</span>
    </div>
  );
}

/** Whose world this is, and its law. */
function Realm({ realm }: { realm: NonNullable<HudState["realm"]> }) {
  const { name, law, tells, mine, left, whole } = realm;
  return (
    <div className={`realm ${mine ? "realm-mine" : ""}`} aria-label={mine ? "Your domain" : "The domain of the rival"}>
      <strong>{name}<b>{left}</b></strong>
      <span>{law}. {mine ? tells : "Hurt the owner to break it, or open your own."}</span>
      <i><u style={{ transform: `scaleX(${whole})` }} /></i>
    </div>
  );
}

const CONTEST = ["struggle", "realm", "charge", "stopped"] as const;
function Contest({ store, voice, touch }: { store: HudStore; voice: boolean; touch: boolean }) {
  const { struggle, realm, charge, stopped } = useHud(store, CONTEST);
  if (struggle) return <Struggle struggle={struggle} voice={voice} touch={touch} />;
  return realm && !charge && !stopped ? <Realm realm={realm} /> : null;
}

const PLATES = ["phase", "bossId", "duel", "face", "hp", "bossHp", "bossHpMax", "timeLeft", "anger", "guards", "hype", "shut", "boosts", "edge", "used", "caught", "escape", "locked", "hit", "charge", "stopped", "ails", "held", "near", "banner", "bossLine", "rivalHype", "rivalBoosts", "rivalAils"] as const;
export type Plates = Pick<HudState, typeof PLATES[number]>;

export function Hud({ store, nickname, voice = false, touch = false }: { store: HudStore; nickname: string; voice?: boolean; touch?: boolean }) {
  const hud = useHud(store, PLATES);
  const boss = BOSSES[hud.bossId];
  const live = hud.phase === "fight" || hud.phase === "final";
  return (
    <>
      {hud.duel && (live || hud.phase === "intro" || (hud.phase === "ko" && hud.duel.won === null)) && <Versus store={store} hud={hud} duel={hud.duel} nickname={nickname} />}
      {live && !hud.duel && (
        <>
          <div className="plate plate-you">
            {hud.face && <img className="plate-face" src={hud.face} alt="" />}
            <span className="plate-name">{nickname}</span>
            <Bar value={hud.hp} max={100} side="you" />
            <Meters store={store} />
            <Hype fever={hud.hype} shut={hud.shut} label="Your hype" />
            <Boosts chips={hud.boosts} edge={hud.edge} />
          </div>
          {hud.timeLeft !== null && <div className={`clock ${hud.timeLeft <= 10 ? "clock-hot" : ""}`}>{hud.timeLeft}</div>}
          <div className="plate plate-boss">
            <span className="plate-name">{boss.name}{hud.anger > 0 && <b className="anger" aria-label={`Strengthened ${hud.anger} times`}>{"\u25c6".repeat(hud.anger)}</b>}</span>
            <Bar value={hud.bossHp} max={hud.bossHpMax} side="boss" />
            {hud.guards.length > 0 && <p className="guards">Trained for <b>{hud.guards.join(", ")}</b></p>}
          </div>
        </>
      )}
      {live && !hud.duel && hud.used.length > 0 && (
        <aside className="spent" aria-label="Used words">
          <h2>Already said</h2>
          <ul>
            {hud.used.slice(-8).reverse().map((u, i) => (
              <li key={u.key} className={hud.caught === u.key ? "caught" : i === 0 ? "just" : ""}>
                <s>{u.name}</s>
              </li>
            ))}
          </ul>
          {hud.used.length > 8 && <p>and {hud.used.length - 8} more</p>}
        </aside>
      )}
      {hud.escape && hud.phase === "fight" && (
        <div className="jump-hint">{hud.escape === "jump" ? <>Jump <kbd>Space</kbd></> : hud.escape === "roll" ? <>Roll <kbd>Shift</kbd></> : hud.escape === "parry" ? <>Parry <kbd>F</kbd></> : hud.escape === "red" ? <>Get out of the red</> : <>Get out of the way</>}</div>
      )}
      {live && !hud.locked && <i key={hud.hit} className={`cross ${hud.duel ? "" : "cross-low"} ${hud.hit ? "cross-hit" : ""}`} aria-hidden="true" />}
      {hud.charge && hud.phase === "fight" && <Countdown charge={hud.charge} solo={!hud.duel} answer={hud.hype.ready} />}
      {live && <Contest store={store} voice={voice} touch={touch} />}
      {hud.stopped && live && (
        <div className={`stopped ${hud.stopped.mine ? "" : "stopped-out"}`} role="alert">
          <b key={hud.stopped.left}>{hud.stopped.left}</b>
          <strong>{hud.stopped.mine ? "Time stands still" : "You are frozen in time"}</strong>
          <span>{hud.stopped.mine ? "Only you can move. Go and hit them." : "Nothing you can do. Think of your next word."}</span>
        </div>
      )}
      {live && hud.ails.some((a) => AFTER[a].blind) && <div className="blind" style={{ "--c": hud.ails.includes("dazzle") ? "#fffbe8" : "#0a0618" } as React.CSSProperties} aria-label="You cannot see" />}
      {live && hud.held && (
        <div className="held" aria-label={`In your hand: ${hud.held.name}, ${hud.held.left} left`}>
          <HeldPicture name={hud.held.name} />
          <b>{hud.held.name}</b>
          {hud.held.uses > 12 ? <span>{hud.held.left}</span> : <span className="pips">{Array.from({ length: hud.held.uses }, (_, i) => <i key={i} className={i < hud.held!.left ? "on" : ""} />)}</span>}
          {hud.near && !touch && <em>Swap for {hud.near} <kbd>E</kbd></em>}
        </div>
      )}
      <Banner banner={hud.banner} hidden={hud.phase === "title" || hud.phase === "recap" || hud.phase === "lost"} />
      <BossLine line={hud.bossLine} hidden={!live && hud.phase !== "intro" && hud.phase !== "lost"} />
    </>
  );
}

/** The thing in the hand, drawn from its own model when it was picked up. */
function HeldPicture({ name }: { name: string }) {
  const url = useSyncExternalStore(onIcons, () => iconOf(name));
  return url ? <img className="held-pic" src={url} alt="" /> : null;
}

function Banner({ banner, hidden }: { banner: HudState["banner"]; hidden: boolean }) {
  const [shown, setShown] = useState(banner);
  useEffect(() => {
    setShown(banner);
    const t = setTimeout(() => setShown(null), 1900);
    return () => clearTimeout(t);
  }, [banner]);
  if (!shown || hidden) return null;
  return (
    <div className={`banner ${shown.quiet ? "banner-quiet" : ""}`} key={shown.id} aria-live="polite">
      <span className="banner-top">{shown.top}</span>
      <strong style={{ color: shown.tone, fontSize: `min(${shown.text.length > 18 ? 2 : 2.5}rem, ${Math.round(110 / Math.max(shown.text.length, 7))}vw)` }}>{shown.text}</strong>
      {shown.sub && <span className="banner-sub">{shown.sub}</span>}
    </div>
  );
}

function BossLine({ line, hidden }: { line: HudState["bossLine"]; hidden: boolean }) {
  const [shown, setShown] = useState(line);
  useEffect(() => {
    setShown(line);
    if (!line) return;
    const t = setTimeout(() => setShown(null), 1500 + line.text.length * 38);
    return () => clearTimeout(t);
  }, [line]);
  if (!shown || hidden) return null;
  return (
    <p className="boss-line" key={shown.id}>
      {shown.text}
    </p>
  );
}
