/** Which microphone to use. An empty id means the one the computer prefers. */
export interface Ear {
  id: string;
  name: string;
}
const KEY = "ear";

export function savedEar(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveEar(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Without storage the choice is lost, and the computer decides.
  }
}

/** Every real microphone. Browsers tell their names only after the player has allowed one of them. */
export async function ears(): Promise<Ear[]> {
  const found = await (navigator.mediaDevices?.enumerateDevices?.() ?? Promise.resolve([])).catch(() => []);
  // Chrome lists the preferred one a second time, as "default" and "communications".
  return found.filter((d) => d.kind === "audioinput" && d.label && d.deviceId && !["default", "communications"].includes(d.deviceId)).map((d) => ({ id: d.deviceId, name: d.label }));
}

/** In a phone or tablet the speaker sits next to the microphone. */
export const besideSpeaker = () => window.matchMedia("(pointer: coarse)").matches;
