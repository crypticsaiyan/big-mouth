import { useCallback, useEffect, useRef, useState } from "react";

const KEY = "windowed";

/**
 * Full screen without asking for it. Browsers only allow it right after a tap or a click, so a phone goes with the first
 * button and a computer when a fight starts. Whoever switches it off with the button in the corner is never pulled in again.
 * iPhones have no full screen for pages. There the game fills the screen when it was put on the home screen.
 */
export function useFullScreen(touch: boolean) {
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  const can = !!document.fullscreenEnabled;
  /** Came too early or without a tap. The next button gets it. */
  const waiting = useRef(touch);

  const ask = useCallback(() => {
    if (!can || document.fullscreenElement) return;
    waiting.current = false;
    document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(
      // A phone on its side shows far more of the ring. Only phones know this, and only in full screen.
      () => void (touch && (screen.orientation as { lock?(way: string): Promise<void> } | undefined)?.lock?.("landscape").catch(() => {})),
      () => (waiting.current = true),
    );
  }, [can, touch]);
  const enter = useCallback(() => {
    if (localStorage.getItem(KEY) !== "1") ask();
  }, [ask]);

  useEffect(() => {
    const changed = () => setOn(!!document.fullscreenElement);
    // After the button's own work: sharing a link needs the same tap, and comes first.
    const tapped = (e: MouseEvent) => {
      if (waiting.current && (e.target as Element).closest?.("button")) enter();
    };
    document.addEventListener("fullscreenchange", changed);
    window.addEventListener("click", tapped);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      window.removeEventListener("click", tapped);
    };
  }, [enter]);

  const toggle = useCallback(() => {
    waiting.current = false;
    const leave = !!document.fullscreenElement;
    localStorage.setItem(KEY, leave ? "1" : "0");
    if (leave) void document.exitFullscreen().catch(() => {});
    else ask();
  }, [ask]);

  return { can, on, enter, toggle };
}

/** Somebody who only talks never touches the glass, so the phone would go dark in the middle of a fight. */
export function useAwake(active: boolean) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null, over = false;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => {
        if (over) void l.release();
        else lock = l;
      }, () => {});
    };
    hold();
    // Looking at another app lets go of it.
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, [active]);
}

/** The keyboard of a phone lies over the page. `--keys` is how much of it is covered, so the speech line can sit on top. */
export function useKeyboardRoom(touch: boolean) {
  useEffect(() => {
    const view = window.visualViewport, page = document.documentElement;
    if (!touch || !view) return;
    const fit = () => {
      const covered = view.scale > 1.05 ? 0 : page.clientHeight - view.height - view.offsetTop;
      page.style.setProperty("--keys", `${covered > 80 ? Math.round(covered) : 0}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      page.style.removeProperty("--keys");
    };
  }, [touch]);
}
