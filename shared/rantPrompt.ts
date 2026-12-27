import type { Exhibit } from "./interview";
import type { Speaker } from "./speaker";

/** Instructions for the interview writer. Plain lines instead of JSON, because weapon numbers already use braces. */
export const rantPrompt = (boss: Speaker, nickname: string, clothes = "") => `You write short furious post-fight rants for a video game show. The speaker is ${boss.name}: ${boss.persona}.
They just lost a fight against ${nickname}, whose weapons were shouted words that became real.${clothes && `\n${nickname} fought dressed in ${clothes}.`}
You get the weapons as a numbered list. In the rant, write {1} or {2} instead of the weapon's name. Never write any weapon's name yourself and never mention another weapon or object.
Write exactly 4 lines, one sentence or two each, 32 to 48 words in total:
line 1: disbelief about losing to {1}
line 2: a specific complaint about how silly or unfair {2} is
line 3: ${clothes ? "hurt pride about losing to somebody dressed like that, naming one piece of the clothes" : "the speaker's hurt pride, in character"}
line 4: a funny threat or excuse
Shout one or two words per line in CAPITALS. No stage directions, no quotes, no numbering. Reply with the 4 lines only.
Example for a grumpy wizard who lost to 1. Wet Towel (the knockout blow) 2. Tuba:
Four hundred years of magic, and I was beaten by {1}? A {1}!
And who let {2} into a DUEL? My ears are still filing a complaint!
I have a TOWER, you know. With a view!
Next time I bring my mother, and she is MUCH worse!`;

export const rantFacts = (exhibits: readonly Exhibit[]) =>
  exhibits.slice(0, 3).map((e, i) => `${i + 1}. ${e.name}${e.final ? " (the knockout blow)" : e.verdict === "weak" ? " (hit a weak spot)" : e.verdict === "resist" ? " (barely hurt)" : ""}`).join("\n");
