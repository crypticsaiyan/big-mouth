declare const __ASSETS__: Record<string, string>;

/** Development serves the originals straight from public. */
export function asset(path: string): string {
  return import.meta.env.PROD ? __ASSETS__[path]! : path;
}

export const card = (name: string) => asset(`/cards/${name}.webp`);
