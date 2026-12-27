import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Game, type GameHooks } from "../engine/game";
import { loadCast } from "../engine/actors/cast";
import { loadLetters } from "../engine/fx/letters";
import { look } from "../engine/looks/look";
import { savedOutfit } from "../net/closet";
import { noteFailure } from "../net/watchdog";
import { freshHud, type Hud } from "../engine/state";

const empty = freshHud();

/** Owns the engine for as long as the canvas is mounted. Hooks may change between renders without a restart. */
export function useGame(hooks: GameHooks) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(hooks);
  latest.current = hooks;

  useEffect(() => {
    let made: Game | null = null;
    let gone = false;
    void Promise.all([loadCast(savedOutfit()), loadLetters(), document.fonts.load(`800 20px "${look.letters.family}"`)])
      .then(([cast]) => {
        if (gone || !canvas.current) return;
        made = new Game(canvas.current, {
          forge: (s, k, f, raw) => latest.current.forge(s, k, f, raw),
          onUsed: (e) => latest.current.onUsed(e),
          onRepeat: (s, o) => latest.current.onRepeat(s, o),
          onBossDown: (b, u) => latest.current.onBossDown(b, u),
          onLost: () => latest.current.onLost(),
        }, cast);
        setGame(made);
        if (import.meta.env.DEV) (window as never as { game: Game }).game = made;
      })
      .catch((error: unknown) => {
        setFailed(true);
        noteFailure("graphics", error);
      });
    const resize = () => made?.stage.resize();
    window.addEventListener("resize", resize);
    return () => {
      gone = true;
      window.removeEventListener("resize", resize);
      made?.dispose();
    };
  }, []);

  const hud: Hud = useSyncExternalStore(game ? game.hud.subscribe : noop, game ? game.hud.get : () => empty);
  return { canvas, game, hud, failed };
}

const noop = () => () => {};
