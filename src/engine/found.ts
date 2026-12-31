import { pageIdOf } from "../../shared/book";
import type { Recipe } from "../../shared/recipe";

/** The pages of the attack book this player has said out loud. */
const KEY = "found";
function read(): Set<string> {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return new Set(Array.isArray(x) ? x.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}
export const found = read;
export function find(r: Recipe): void {
  const all = read(), id = pageIdOf(r);
  if (all.has(id)) return;
  localStorage.setItem(KEY, JSON.stringify([...all.add(id)].slice(-300)));
}
