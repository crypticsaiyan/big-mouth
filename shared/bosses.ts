import type { Tag } from "./recipe";

export type BossId = "rustalot" | "soup" | "champion";

export interface BossSpec {
  id: BossId;
  name: string;
  title: string;
  hp: number;
  weak: Partial<Record<Tag, number>>;
  resist: Partial<Record<Tag, number>>;
  /** The Champion watches which kinds of attack you lean on. */
  studiesYou?: boolean;
  intro: string;
  taunts: string[];
  /** Said when you repeat yourself. */
  seenIt: string[];
  weakLines: Partial<Record<Tag, string>>;
  resistLines: Partial<Record<Tag, string>>;
  hurt: string[];
  /** Said when your word helps them instead. */
  gifts: string[];
  finalWord: string;
  /** Things the house crowd yells when you go quiet. All are in the starter armory. */
  hints: string[];
  /** How the interview writer should voice them. */
  persona: string;
}

export const BOSSES: Record<BossId, BossSpec> = {
  rustalot: {
    id: "rustalot",
    name: "Sir Rustalot",
    title: "Knighted in a scrapyard. Failed every inspection.",
    hp: 2900,
    weak: { water: 1.9, magnetic: 2.1, acid: 2, electric: 1.6, cleaning: 1.7, sticky: 1.4 },
    resist: { blade: 0.35, bullet: 0.5, pierce: 0.5, fire: 0.75 },
    intro: "A challenger! With no sword! How modern.",
    taunts: [
      "Speak up! This helmet has terrible acoustics.",
      "I have parked on people with better vocabulary.",
      "Is that silence? Bold strategy.",
      "My armor has armor.",
    ],
    seenIt: ["SEEN IT! Have it back.", "Again? I kept your receipt.", "A rerun! Return to sender."],
    weakLines: {
      water: "NOT WATER! I am mostly iron!",
      magnetic: "Why am I leaving?!",
      acid: "My good bumper!",
      electric: "I am a LIGHTNING ROD with FEELINGS!",
      cleaning: "Do not polish me! The rust is load-bearing!",
      sticky: "My joints! My beautiful joints!",
    },
    resistLines: {
      blade: "Ha! Swords. I eat swords.",
      bullet: "Tink. Tink. Adorable.",
      pierce: "Armor, you fool. ARMOR.",
      fire: "Mmm. Toasty.",
    },
    hurt: ["OOF!", "My knees!", "CLANG!", "That was my good side!", "Who THROWS that?"],
    gifts: ["For ME? How chivalrous!", "Delicious. I feel factory new!", "Your kindness is noted. And useless."],
    finalWord: "Mercy! Or at least... something tasteful!",
    hints: ["water cannon", "lightning strike", "acid spray", "thunder punch", "sledgehammer", "electric kick"],
    persona:
      "a pompous knight welded together from a wrecked taxi and other car parts, who takes himself extremely seriously, mixes old-fashioned insults with car trouble, and is humiliated by how silly the winning weapons were",
  },
  soup: {
    id: "soup",
    name: "The Soup Giant",
    title: "Served hot. Holds grudges.",
    hp: 3650,
    weak: { bread: 2.1, cold: 1.9, cutlery: 2, container: 1.6, dairy: 1.4, cleaning: 1.5, wind: 1.6, electric: 1.5, poison: 1.5 },
    resist: { bullet: 0.5, tiny: 0.5, fire: 0.6, water: 0.7, spicy: 0.6 },
    intro: "You look like a crouton.",
    taunts: ["I have been simmering for THREE DAYS.", "Blow on it all you want.", "Needs salt. YOU need salt.", "I contain multitudes. And barley."],
    seenIt: ["Leftovers?! Have them back!", "I already swallowed that joke.", "Reheated! Disgusting!"],
    weakLines: {
      bread: "NO! NOT THE BREAD! IT ABSORBS!",
      cold: "I'm GAZPACHO! You monster!",
      cutlery: "A SPOON?! In my HOUSE?!",
      container: "Do NOT take me to go!",
      dairy: "I'm a bisque now?! A BISQUE?!",
      cleaning: "Not the dishwasher!",
      wind: "Stop BLOWING on me! I am NOT too hot!",
      electric: "A MICROWAVE?! How dare you!",
      poison: "WHO SPOILED THE SOUP?!",
    },
    resistLines: {
      bullet: "Gulp. Extra seasoning.",
      tiny: "Tiny! Chewy! Next!",
      fire: "Yes. Reduce me. I grow RICHER.",
      water: "You have only made MORE of me!",
      spicy: "Finally, some flavor.",
    },
    hurt: ["SPLOSH!", "My broth!", "You spilled me!", "That was a good noodle!", "BLORP!"],
    gifts: ["Mmm! A garnish!", "You are SEASONING me!", "Second helping, please!"],
    finalWord: "I'm... going... lukewarm...",
    hints: ["ice spikes", "ice punch", "blizzard", "frost breath", "ice arrow", "body slam"],
    persona:
      "an enormous melodramatic bowl of soup who is deeply insulted, speaks in food metaphors, and keeps mentioning how long the recipe took",
  },
  champion: {
    id: "champion",
    name: "The Champion",
    title: "Says everything you said. Louder.",
    hp: 7000,
    weak: { sound: 1.8, dark: 1.7, love: 1.8, gross: 1.5, toy: 1.4 },
    resist: { money: 0.5, sport: 0.6 },
    studiesYou: true,
    intro: "I watched your tapes. Cute. My turn.",
    taunts: ["I know every word you know.", "Say something ORIGINAL.", "This belt? It's a dictionary.", "I rehearse in the mirror. The mirror quits."],
    seenIt: ["That's in my highlight reel already!", "You're quoting yourself?!", "I SAID that. Last round."],
    weakLines: { sound: "Nobody is louder than ME!", dark: "Who turned off my SPOTLIGHT?!", love: "Stop! I have a brand!", gross: "Not on the BELT!", toy: "That's... actually adorable. OW." },
    resistLines: { money: "I sleep on that.", sport: "I INVENTED that." },
    hurt: ["My jaw!", "That wasn't in the tapes!", "Not the teeth!", "Who writes your material?!", "OW! Good one!"],
    gifts: ["Fan mail! I love it!", "Even YOU cheer for me!", "I will sign that later."],
    finalWord: "Say it. Say something nobody has EVER said.",
    hints: ["sonic boom", "shadow slash", "uppercut", "poison gas", "shadow punch", "rocket launcher"],
    persona:
      "an arrogant celebrity wrestling champion with a huge mouth who insists the loss was rigged, refers to himself by title, and is secretly impressed",
  },
};

export const BOSS_ORDER: BossId[] = ["rustalot", "soup", "champion"];
