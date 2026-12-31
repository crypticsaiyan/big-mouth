import { useEffect, useState } from "react";
import { PICTURES, type Picture } from "../engine/gfx/pace";

interface Props {
  touch: boolean;
  muted: boolean;
  onMute(): void;
  picture: Picture;
  onPicture(picture: Picture): void;
  full: { can: boolean; on: boolean; toggle(): void };
  /** The crowd button, which looks after itself. */
  crowd: React.ReactNode;
  /** In training the attack book is one tap away. */
  onBook: (() => void) | null;
  /** What leaving costs. Null when it costs nothing. */
  price: string | null;
  onLeave(): void;
  keyName(code: string): string;
}

/** Everything that is not fighting, behind one small button, so nothing lies over the ring. The fight goes on meanwhile. */
export function FightMenu({ touch, muted, onMute, picture, onPicture, full, crowd, onBook, price, onLeave, keyName }: Props) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!open) return setSure(false);
    if (document.pointerLockElement) document.exitPointerLock();
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  // A caught mouse cannot click, so Tab opens the menu as well.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || (!document.pointerLockElement && document.activeElement !== document.body)) return;
      if (open) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  // A click leaves no focus behind, or Enter and Space would press it again instead of speaking and jumping.
  const quiet = { onPointerDown: (e: React.PointerEvent) => e.preventDefault() };
  return (
    <div className={`fight-menu ${open ? "is-open" : ""}`}>
      <div className="fight-menu-bar">
        <button className="chip" {...quiet} onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Close" : <>Menu{!touch && <kbd>Tab</kbd>}</>}</button>
        {onBook && !open && <button className="chip chip-book" {...quiet} onClick={onBook}>Attack book</button>}
      </div>
      {open && (
        <div className="fight-menu-list" role="group" aria-label="Menu">
          <button className="chip" {...quiet} onClick={onMute} aria-pressed={muted}>{muted ? "Sound off" : "Sound on"}</button>
          {full.can && <button className="chip" {...quiet} onClick={full.toggle}>{full.on ? "Exit full screen" : "Full screen"}</button>}
          <div className="levels" role="group" aria-label="Picture quality">
            <span>Picture</span>
            {PICTURES.map((p) => <button key={p} className="chip" {...quiet} onClick={() => onPicture(p)} aria-pressed={p === picture}>{p}</button>)}
          </div>
          {crowd}
          {!touch && (
            <dl>
              <div><dt>Speak</dt><dd><kbd>Enter</kbd></dd></div>
              <div><dt>Run</dt><dd>{["KeyW", "KeyA", "KeyS", "KeyD"].map((k) => <kbd key={k}>{keyName(k)}</kbd>)}</dd></div>
              <div><dt>Strike</dt><dd><kbd>Click</kbd> <kbd>{keyName("KeyR")}</kbd></dd></div>
              <div><dt>Roll</dt><dd><kbd>Shift</kbd></dd></div>
              <div><dt>Jump</dt><dd><kbd>Space</kbd></dd></div>
              <div><dt>Parry</dt><dd><kbd>{keyName("KeyF")}</kbd></dd></div>
              <div><dt>Pick up</dt><dd><kbd>{keyName("KeyE")}</kbd></dd></div>
              <div><dt>Free camera</dt><dd><kbd>{keyName("KeyQ")}</kbd></dd></div>
            </dl>
          )}
          <button className="chip chip-leave" {...quiet} onClick={() => (price && !sure ? setSure(true) : onLeave())}>{sure ? price : "Leave the fight"}</button>
        </div>
      )}
    </div>
  );
}
