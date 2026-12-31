import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { Options, quiet, type Choices } from "./Options";

interface Props extends Choices {
  touch: boolean;
  /** In training the attack book is one tap away. */
  onBook: (() => void) | null;
  /** What leaving costs. Null when it costs nothing. */
  price: string | null;
  onLeave(): void;
  keyName(code: string): string;
}

/** Everything that is not fighting, behind one small button, so nothing lies over the ring. The fight goes on meanwhile. */
export function FightMenu({ touch, onBook, price, onLeave, keyName, ...choices }: Props) {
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
  return (
    <div className={`fight-menu ${open ? "is-open" : ""}`}>
      <div className="fight-menu-bar">
        <button className="tool" {...quiet} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close the menu" : "Menu"}><Icon name="gear" />{!touch && <kbd>{open ? "Esc" : "Tab"}</kbd>}</button>
        {onBook && !open && <button className="tool tool-book" {...quiet} onClick={onBook} aria-label="Attack book"><Icon name="book" /><span>Attack book</span></button>}
      </div>
      {open && (
        <div className="fight-menu-list" role="group" aria-label="Menu">
          <Options {...choices} />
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
          <button className="btn btn-leave" {...quiet} onClick={() => (price && !sure ? setSure(true) : onLeave())}><Icon name="leave" />{sure ? price : "Leave the fight"}</button>
        </div>
      )}
    </div>
  );
}
