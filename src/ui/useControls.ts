import { useEffect, useRef, useState } from "react";
import type { Game } from "../engine/game";

/** Physical keys, so WASD sits in the same place on every keyboard layout. */
const WAYS: Record<string, [x: number, y: number]> = {
  KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};
const LOOK = 0.0026;

/**
 * Keyboard and mouse. WASD or arrows run, Space jumps, Shift rolls, the mouse aims and the left button (or R) uses what is in the hands.
 * E takes what lies there, F or the right button parries, Q switches between the crosshair and a camera that follows the rival.
 * With wings on, holding Space climbs.
 * Enter opens the speech line. While it is open the arrows still run, so typing never pins you down.
 */
export function useControls(game: Game | null, active: boolean, playing: boolean, input: React.RefObject<HTMLInputElement | null>) {
  const held = useRef(new Set<string>());

  // Between two rounds the mouse stays caught. When the show is over it is free again.
  useEffect(() => {
    if (!playing && document.pointerLockElement) document.exitPointerLock();
    if (!playing) game?.aim(false);
  }, [game, playing]);

  useEffect(() => {
    if (!game || !active) return;
    const keys = held.current;
    const pressed = new Set<string>();
    const typing = () => document.activeElement === input.current;
    const steer = () => {
      let x = 0, y = 0;
      for (const k of keys) {
        x += WAYS[k]![0];
        y += WAYS[k]![1];
      }
      game.steer(Math.sign(x), Math.sign(y));
    };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // While two attacks push, every key is a push, even in the middle of a word.
      if (game.duel?.pushing) {
        e.preventDefault();
        if (!e.repeat) game.duel.mash();
        return;
      }
      // A key held before Enter must not type itself into the new word.
      if (!typing()) pressed.add(e.code);
      else if (e.repeat && pressed.has(e.code)) return e.preventDefault();
      const arrow = e.code.startsWith("Arrow");
      if (WAYS[e.code] && (arrow || !typing())) {
        keys.add(e.code);
        steer();
        e.preventDefault();
        return;
      }
      if (typing()) {
        if (e.key === "Escape") input.current?.blur();
        return;
      }
      if (e.repeat) return;
      if (e.code === "Space") {
        game.jump();
        game.climb(true);
      } else if (e.code === "KeyF") game.parry();
      else if (e.code === "KeyE") game.grab();
      else if (e.code === "KeyR") game.attack(true);
      else if (e.key === "Shift") game.roll();
      else if (e.code === "KeyQ") game.toggleLock();
      else if (e.key === "Enter" || e.key.length === 1) {
        // Enter opens the line. Any other letter does too, and is not lost.
        if (e.target instanceof HTMLButtonElement && e.key === "Enter") return;
        input.current?.focus();
        if (e.key !== "Enter") return;
      } else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      pressed.delete(e.code);
      if (e.code === "Space") game.climb(false);
      if (e.code === "KeyR") game.attack(false);
      if (keys.delete(e.code)) steer();
    };
    const drop = () => {
      keys.clear();
      pressed.clear();
      game.climb(false);
      game.attack(false);
      steer();
    };
    // The first click also catches the mouse for aiming. Escape gives the mouse back.
    const canvas = game.stage.canvas;
    const click = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (e.button === 2) return game.parry();
      // The wheel and the side buttons would press it without ever letting it go.
      if (e.button !== 0) return;
      // A half typed word survives a swing.
      if (document.pointerLockElement === canvas) return game.attack(true);
      input.current?.blur();
      game.attack(true);
      void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
    };
    const release = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button === 0) game.attack(false);
    };
    // A button pressed or let go while another one is held sends no pointerdown or pointerup, only a pointermove that names it.
    const chord = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || (e.button !== 0 && e.button !== 2)) return;
      if (!(e.buttons & (e.button === 2 ? 2 : 1))) release(e);
      else if (e.target === canvas) click(e);
    };
    const caught = () => {
      const mine = document.pointerLockElement === canvas;
      game.aim(mine);
      // Losing the mouse lets go of the button. Catching it comes with the first click, which may still be held.
      if (!mine) game.attack(false);
    };
    caught();
    const move = (e: MouseEvent) => {
      if (document.pointerLockElement === canvas) game.look(e.movementX * LOOK, e.movementY * LOOK * 0.8);
    };
    const menu = (e: Event) => e.preventDefault();
    canvas.addEventListener("contextmenu", menu);
    canvas.addEventListener("pointerdown", click);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointermove", chord);
    document.addEventListener("pointerlockchange", caught);
    window.addEventListener("mousemove", move);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", drop);
    return () => {
      drop();
      canvas.removeEventListener("contextmenu", menu);
      canvas.removeEventListener("pointerdown", click);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointermove", chord);
      document.removeEventListener("pointerlockchange", caught);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", drop);
    };
  }, [game, active, input]);
}

/** What is printed on a physical key, so a French keyboard reads Z Q S D. Browsers that cannot tell get the US names. */
export function useKeyNames(): (code: string) => string {
  const [names, setNames] = useState<ReadonlyMap<string, string> | null>(null);
  useEffect(() => {
    const { keyboard } = navigator as { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } };
    void keyboard?.getLayoutMap?.().then(setNames, () => {});
  }, []);
  return (code) => names?.get(code)?.toUpperCase() ?? code.replace(/^Key/, "");
}
