import { describe, expect, it } from "vitest";
import { BOSSES } from "../shared/bosses";
import { checkScript, cueTimes, pickExhibits, templateScript, type Exhibit } from "../shared/interview";

const exhibits: Exhibit[] = [
  { name: "Frozen Trout", damage: 189, verdict: "plain", final: false },
  { name: "Wet Sock", damage: 999, verdict: "weak", final: true },
];
const boss = BOSSES.rustalot;

describe("the interview fact check", () => {
  it("fills in real names and accepts a script about the real fight", () => {
    const r = checkScript(["A {1}! In MY tournament?! I have trained for thirty long years!", "And then a {2}. A single, damp {2}. I demand a rematch!"], exhibits, boss);
    expect(r).toMatchObject({ ok: true, mentioned: ["Frozen Trout", "Wet Sock"] });
    expect(r.ok && r.lines[1]).toContain("Wet Sock");
  });
  it.each([
    ["a weapon number that does not exist", ["They hit me with {1} and then with {7}, can you believe it?", "I will never recover from this, never ever!"]],
    ["a weapon nobody used", ["They hit me with {1} and {2} and then a chainsaw appeared!", "A chainsaw! In a tournament! I demand a rematch today!"]],
    ["a script that ignores the fight", ["I am very upset about today and I will be back next year.", "No more questions from anybody, thank you, goodbye forever!"]],
    ["a script that is too short", ["{1}.", "{2}."]],
    ["a script that shouts every word", ["I CANNOT BELIEVE THAT {1} HAS ENDED MY CAREER!", "AND THEN {2} CAME ALONG AND RUINED MY WHOLE ENTIRE DAY!"]],
  ])("rejects %s", (_n, lines) => expect(checkScript(lines, exhibits, boss).ok).toBe(false));
  it("lets a boss talk about their own things", () =>
    expect(checkScript(["My sword! My shield! Useless against a {1} and a soggy {2}!", "Thirty years of training, and THIS is how it ends?!"], exhibits, boss).ok).toBe(true));
  it("has a passing hand-written rant for every boss", () => {
    for (const b of Object.values(BOSSES)) {
      const lines = templateScript(pickExhibits(exhibits), b);
      expect(checkScript(lines.map((l) => l.replaceAll("Wet Sock", "{2}").replaceAll("Frozen Trout", "{1}")), exhibits, b)).toMatchObject({ ok: true });
    }
  });
  it("puts the final word first and times subtitles to the end of the clip", () => {
    expect(pickExhibits(exhibits)[0]!.name).toBe("Wet Sock");
    const cues = cueTimes(["short", "a much longer line than that"], 10);
    expect(cues.at(-1)!.until).toBeCloseTo(10);
    expect(cues[1]!.until - cues[1]!.at).toBeGreaterThan(cues[0]!.until);
  });
});
