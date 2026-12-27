import { useRef, useState } from "react";
import type { Game } from "../engine/game";

const REACH = 52;

/** Phones: the left thumb runs, the right thumb looks around, three buttons roll, parry and jump. */
export function ThumbPad({ game }: { game: Game }) {
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const eye = useRef<{ x: number; y: number } | null>(null);
  const run = (dx: number, dy: number) => {
    const far = Math.max(1, Math.hypot(dx, dy) / REACH);
    setStick((s) => s && { ...s, dx: dx / far, dy: dy / far });
    game.steer(dx / far / REACH, -dy / far / REACH);
  };
  const stop = () => {
    setStick(null);
    game.steer(0, 0);
  };
  return (
    <>
      <div
        className="thumb thumb-run"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
        }}
        onPointerMove={(e) => stick && run(e.clientX - stick.x, e.clientY - stick.y)}
        onPointerUp={stop}
        onPointerCancel={stop}
      />
      <div
        className="thumb thumb-look"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          eye.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!eye.current) return;
          game.look((e.clientX - eye.current.x) * 0.006, (e.clientY - eye.current.y) * 0.004);
          eye.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (eye.current = null)}
        onPointerCancel={() => (eye.current = null)}
      />
      {stick && (
        <i className="stick" style={{ left: stick.x, top: stick.y }} aria-hidden="true">
          <i style={{ translate: `${stick.dx}px ${stick.dy}px` }} />
        </i>
      )}
      <div className="moves">
        <button type="button" onPointerDown={() => game.attack(true)} onPointerUp={() => game.attack(false)} onPointerCancel={() => game.attack(false)}>Hit</button>
        <button type="button" onPointerDown={() => game.roll()}>Roll</button>
        <button type="button" onPointerDown={() => game.parry()}>Parry</button>
        <button
          type="button"
          onPointerDown={() => {
            game.jump();
            game.climb(true);
          }}
          onPointerUp={() => game.climb(false)}
          onPointerCancel={() => game.climb(false)}
        >Jump</button>
      </div>
    </>
  );
}
