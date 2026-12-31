import { ConvexReactClient } from "convex/react";

/** Live connection to our Convex backend. The show still runs without it, on the starter armory. */
export const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL ?? "https://offline.invalid", {
  // Closing the page in the middle of a heartbeat loses nothing. Matches ask for themselves, see useDuel.ts.
  unsavedChangesWarning: false,
});

/** Anonymous player secret. Proves "this is my run" without any login. Never shown to anyone. */
export const me = (() => {
  const saved = localStorage.getItem("player");
  if (saved && saved.length >= 20) return saved;
  const made = crypto.randomUUID();
  localStorage.setItem("player", made);
  return made;
})();

export function savedNickname(): string {
  return localStorage.getItem("nick") || `Loudmouth ${Math.floor(Math.random() * 90 + 10)}`;
}

/** Resolves to `fallback` when the promise is slow or fails, so the network can never stop the show. */
export function patient<T, F>(work: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    work.then(
      (value) => {
        clearTimeout(t);
        resolve(value);
      },
      () => {
        clearTimeout(t);
        resolve(fallback);
      },
    );
  });
}
