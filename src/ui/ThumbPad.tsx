import { useEffect, useRef } from "react";
import type { Game } from "../engine/game";
import type { Hud } from "../engine/state";
import { flying, Strike, strikeOf } from "./Actions";
import { Icon } from "./Icon";

const REACH = 52;
type Touch = React.PointerEvent<HTMLElement>;

/**
 * Phones: the left thumb runs, the right thumb looks around and presses the buttons. Every finger is followed on its own,
 * so a third one on the glass changes nothing. The stick is moved by hand, because React has enough to do in a fight.
 */
export function ThumbPad({ game, hud }: { game: Game; hud: Pick<Hud, "held" | "near" | "boosts"> }) {
  const stick = useRef<HTMLElement>(null);
  const foot = useRef<{ id: number; x: number; y: number } | null>(null);
  const eye = useRef<{ id: number; x: number; y: number } | null>(null);

  const stop = () => {
    foot.current = null;
    if (stick.current) stick.current.hidden = true;
    game.steer(0, 0);
  };
  const run = (e: Touch) => {
    const from = foot.current, i = stick.current;
    if (!from || from.id !== e.pointerId || !i) return;
    const dx = e.clientX - from.x, dy = e.clientY - from.y, far = Math.max(1, Math.hypot(dx, dy) / REACH) * REACH;
    (i.firstChild as HTMLElement).style.translate = `${(dx / far) * REACH}px ${(dy / far) * REACH}px`;
    game.steer(dx / far, -dy / far);
  };
  const open = (e: Touch) => {
    if (eye.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    eye.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const turn = (e: Touch) => {
    const from = eye.current;
    if (from?.id !== e.pointerId) return;
    game.look((e.clientX - from.x) * 0.006, (e.clientY - from.y) * 0.004);
    from.x = e.clientX;
    from.y = e.clientY;
  };
  const shut = (e: Touch) => {
    if (eye.current?.id === e.pointerId) eye.current = null;
  };
  // The bell or a knockout takes the buttons away while thumbs are still on them.
  useEffect(
    () => () => {
      game.steer(0, 0);
      game.attack(false);
      game.climb(false);
    },
    [game],
  );

  const { held, near } = hud, up = flying(hud);
  const rest = { onPointerMove: turn, onLostPointerCapture: shut };
  return (
    <>
      <div
        className="thumb thumb-run"
        onPointerDown={(e) => {
          // While two attacks push, a tap anywhere is a push.
          if (game.duel?.mash() || foot.current || !stick.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          foot.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          Object.assign(stick.current.style, { left: `${e.clientX}px`, top: `${e.clientY}px` });
          (stick.current.firstChild as HTMLElement).style.translate = "none";
          stick.current.hidden = false;
        }}
        onPointerMove={run}
        onLostPointerCapture={(e) => foot.current?.id === e.pointerId && stop()}
      />
      <div className="thumb thumb-look" onPointerDown={(e) => void (game.duel?.mash() || open(e))} {...rest} />
      <i ref={stick} className="stick" hidden aria-hidden="true"><i /></i>
      <div className="moves">
        {/* The thumb that strikes can also slide to look around. */}
        <button
          type="button" className="move-hit"
          onPointerDown={(e) => {
            game.attack(true);
            open(e);
          }}
          onPointerUp={() => game.attack(false)} onPointerCancel={() => game.attack(false)} {...rest}
        ><Strike held={held} /><b>{strikeOf(hud).name}</b></button>
        <button type="button" className="move-roll" onPointerDown={() => game.roll()}><Icon name="roll" /><b>Roll</b></button>
        <button type="button" className="move-parry" onPointerDown={() => game.parry()}><Icon name="shield" /><b>Parry</b></button>
        <button
          type="button" className="move-jump"
          onPointerDown={() => {
            game.jump();
            game.climb(true);
          }}
          onPointerUp={() => game.climb(false)}
          onPointerCancel={() => game.climb(false)}
        ><Icon name="jump" /><b>{up ? "Climb" : "Jump"}</b></button>
        {held && near && <button type="button" className="move-swap" onPointerDown={() => game.grab()}><Icon name="swap" /><b>{near}</b></button>}
      </div>
    </>
  );
}
