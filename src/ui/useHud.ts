import { useMemo, useSyncExternalStore } from "react";
import type { Hud, HudStore } from "../engine/state";

/** Keep the previous snapshot while only other parts of the picture change. */
export function useHud<K extends keyof Hud>(store: HudStore, fields: readonly K[]): Pick<Hud, K> {
  const read = useMemo(() => {
    let last = store.get();
    return () => {
      const now = store.get();
      if (now !== last) for (const k of fields) if (last[k] !== now[k]) {
        last = now;
        break;
      }
      return last;
    };
  }, [store, fields]);
  return useSyncExternalStore(store.subscribe, read);
}
