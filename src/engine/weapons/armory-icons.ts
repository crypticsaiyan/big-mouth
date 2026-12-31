/** Small pictures of the things in hand, by name, for the HUD. No three.js here, so the page can show them cheaply. */
const shots = new Map<string, string>();
const ears = new Set<() => void>();

export const iconOf = (name: string): string | null => shots.get(name) ?? null;

export function keepIcon(name: string, url: string): void {
  shots.set(name, url);
  if (shots.size > 128) shots.delete(shots.keys().next().value!);
  for (const hear of ears) hear();
}

export function onIcons(hear: () => void): () => void {
  ears.add(hear);
  return () => void ears.delete(hear);
}
