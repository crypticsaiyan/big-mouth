import { cleanShout } from "./idea";

/**
 * First gate for anything other players will see. The AI is a second gate and may still refuse.
 * Words are stored in rot13 so nobody has to read them while reviewing this file.
 */
const rot13 = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));

const WORDS = new Set(
  rot13(
    "shpx shpxre shpxvat shpxrq fuvg fuvggl phag ovgpu ovgpurf onfgneq juber fyhg nffubyr qvpx qvpxf pbpx pbpxf chffl gvgf gvggvrf obbof obbo " +
      "cravf intvan qvyqb ohggcyht cbea cbeab frk frkl oybjwbo unaqwbo phz wvmm betl intvany nany nahf fcrez obare ahqr anxrq encr encvfg encrq zbyrfg " +
      "avttre avttref avttn avttnf snttbg snttbgf snt qlxr genaal ergneq ergneqrq fcvp xvxr puvax tbbx jrgonpx cnxv pbba orngare gbjryurnq " +
      "anmv anmvf uvgyre ubybpnhfg xxx yleapu yleapuvat tnfpunzore fynir fynirel wvuno vfvf grebevfg grebevfz nydnrqn fhvpvqr frysunez cnrqb crqb crqbcuvyr puvyqcbea wrjf wrj",
  ).split(" "),
);

/** Caught even when hidden inside longer words. Kept short, because "Scunthorpe" is innocent. */
const STEMS = rot13("shpx avttre snttbg puvyqcbea juvgrcbjre").split(" ");

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

export function isDecent(raw: string): boolean {
  const plain = raw.toLowerCase().replace(/[013457@$!]/g, (c) => LEET[c] ?? c);
  for (const text of [cleanShout(raw), cleanShout(plain)]) {
    const words = text.split(" ");
    if (words.some((w) => WORDS.has(w) || (w.endsWith("s") && WORDS.has(w.slice(0, -1))))) return false;
    const joined = words.join("");
    if (WORDS.has(joined) || STEMS.some((s) => joined.includes(s))) return false;
  }
  return true;
}

/** A nickname that is safe to print next to a weapon forever. */
export function safeNickname(raw: string): string {
  const name = raw.replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 18);
  return name.length >= 2 && isDecent(name) ? name : "Loudmouth";
}
