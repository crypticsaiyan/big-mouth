import { STOP_INTRO_MS, STOP_MS, type Halt } from "./halt";
import { FISTS, type Item } from "./items";
import type { Recipe } from "./recipe";
import { statsFor } from "./power";
import { STRUGGLE } from "./struggle";

/**
 * What a browser says about its own fighter cannot be checked, but it can be too early to be true. Letters have to become
 * a weapon, arms have to swing, magazines empty one shot at a time. All times are in milliseconds.
 */

/** From the news of a word until its letters are a thing. Nothing on any screen is faster, see engine/weapons/forging.ts. */
const LETTERS_MS = 250;
/** Whoever asked for a thing may reach for it first. After that it belongs to the faster one. */
export const FIRST_GRAB_MS = 1500;
/** News comes in bunches on a bad connection, so everything counted by the clock has this much room. */
export const SLACK_MS = 500;
/** A guard or a boost works from here on at the latest, whenever the browser reports it. Waiting for a scene does not count, see `held`. */
export const TAKE_MS = 5000;
/** A guard that was never put up in this time is gone. */
export const HEAL_MS = 15_000;
/** Fire burns at least this long, however fast somebody rolls. */
export const BURN_MS = 1000;
/** From one kick at the end of a series to the next one, a little less than the hands need. */
export const SERIES_MS = FISTS.reduce((sum, f) => sum + f.pace * 1000, 0) - SLACK_MS;

/** How long everybody had to stand still since then: stopped time and struggles. A little too much is fine. */
export const held = (since: number, halt: Halt | undefined, struggle: { at: number } | undefined): number =>
  (halt && halt.until > since ? STOP_MS + STOP_INTRO_MS : 0) + (struggle && struggle.at + STRUGGLE.ms > since ? STRUGGLE.ms + 3000 : 0);

/** The first moment in which somebody can dodge or parry a word. Matches that began before this was recorded have no limit. */
export const earliest = (readyAt: number | undefined, recipe: Recipe): number => (readyAt === undefined ? 0 : readyAt + LETTERS_MS + statsFor(recipe).windup * 1000);

/** How many uses of a thing are possible since somebody first picked it up. */
export const usesBy = (item: Item, takenAt: number | undefined, now: number): number =>
  takenAt === undefined ? item.uses : Math.min(item.uses, 1 + Math.floor((now - takenAt + SLACK_MS) / (item.pace * 1000)));

/**
 * Whoever strikes sees it land as well. One blow that only one of them saw means a slow connection. A match full of them
 * means that somebody does not play by the rules, and nobody can say who, so nobody wins it.
 */
export const DISPUTE = {
  /** Health in blows that one side saw land and the other side says it never felt. */
  most: 100,
  /** With this part of them admitted it is only a bad connection. */
  admitted: 0.2,
  /** A blow counts as admitted from this part of its worth on. Armor and domains take their share. */
  felt: 0.2,
};
/** Is this still an honest difference of opinion? */
export const disputed = (denied: number, admitted: number): boolean => denied >= DISPUTE.most && admitted < denied * DISPUTE.admitted;
