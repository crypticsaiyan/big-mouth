import type { BossId } from "../../shared/bosses";
import { pickBy } from "../../shared/speaker";

/** Who speaks how: an AssemblyAI voice for each boss. */
export const CAST: Record<BossId, string> = { rustalot: "aai-hoyt", soup: "aai-gregorio", champion: "aai-arno" };

const PLAYER_VOICES = ["aai-peter", "aai-kendra", "aai-wallace", "aai-charlotte", "aai-irwin", "aai-darla"];

/** A losing player always gets the same voice, picked by nickname. */
export const castPlayer = (nickname: string): string => PLAYER_VOICES[pickBy(nickname, PLAYER_VOICES.length)]!;
