/** How this player wants to speak. Kept for the session, so nobody is asked before every match. */
export type Voice = "mic" | "type";
const KEY = "voice";

export function savedVoice(): Voice | null {
  try {
    const v = sessionStorage.getItem(KEY);
    return v === "mic" || v === "type" ? v : null;
  } catch {
    return null;
  }
}

export function saveVoice(v: Voice | null): void {
  try {
    if (v) sessionStorage.setItem(KEY, v);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Without storage the choice lasts until the page is closed.
  }
}

/** Would the microphone open without a question? After a reload some browsers ask again, and only a click may lead to that. */
export async function mayListen(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state === "granted";
  } catch {
    return false;
  }
}
