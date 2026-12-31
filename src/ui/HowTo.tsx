import { useEffect, useRef } from "react";

interface Props {
  touch: boolean;
  /** What is printed on a key of this keyboard. */
  keyName(code: string): string;
  onBack(): void;
}

/** The rules on one card. The controls are those of the device in front of the player. */
export function HowTo({ touch, keyName, onBack }: Props) {
  const done = useRef<HTMLButtonElement>(null);
  // The button is at the end, and the card has to open at its beginning.
  useEffect(() => done.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);

  const controls: [string, React.ReactNode][] = touch
    ? [
        ["Speak", "The microphone, or type in the line at the bottom"],
        ["Run and aim", "Left thumb runs, right thumb aims"],
        ["Strike", "The big red button"],
        ["Get away", "Roll or Jump"],
        ["Strike back", "Parry, when the blow glints"],
        // iPhones do not let a page fill the screen, unless it starts from the home screen.
        ...(document.fullscreenEnabled || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches ? [] : [["Full screen", "Share, then Add to Home Screen"] as [string, string]]),
      ]
    : [
        ["Speak", <>The microphone, or <kbd>Enter</kbd> to type</>],
        ["Run", <>{["KeyW", "KeyA", "KeyS", "KeyD"].map((k) => <kbd key={k}>{keyName(k)}</kbd>)}</>],
        ["Aim and strike", <>Move the mouse and <kbd>Click</kbd></>],
        ["Get away", <>Roll <kbd>Shift</kbd> or jump <kbd>Space</kbd></>],
        ["Strike back", <>Parry <kbd>{keyName("KeyF")}</kbd> when the blow glints</>],
      ];

  return (
    <section className="card lobby howto" aria-labelledby="howto-title">
      <h2 id="howto-title">How to play</h2>
      <p className="card-sub">Your mouth is your weapon. In a duel, first to two knockouts wins.</p>
      {/* On a low screen only this part scrolls, so "Got it" stays in sight. */}
      <div className="card-body">
        <ol>
          <li><b>Say any attack.</b> "Shark attack", "katana", "dragon wings". Whatever you say, it happens.</li>
          <li><b>Only once.</b> A used idea is gone for everyone. Repeat it and it hurts you.</li>
          <li><b>Royal Rumble.</b> Six in one ring, one life each. Last one standing wins.</li>
          <li><b>Leave the red.</b> The ground turns red where a blow will land.</li>
          <li><b>Mind your mana.</b> Words cost mana. Time, punches and parries bring it back.</li>
          <li><b>Make combos.</b> Soak them, then say lightning. The attack book lists all five.</li>
          <li><b>Earn your mega.</b> Fight well to fill the hype meter, then shout something huge, like "black hole".</li>
        </ol>
        <h3>Controls</h3>
        <dl>
          {controls.map(([what, how]) => <div key={what}><dt>{what}</dt><dd>{how}</dd></div>)}
        </dl>
      </div>
      <button className="btn btn-main" ref={done} onClick={onBack}>Got it</button>
    </section>
  );
}
