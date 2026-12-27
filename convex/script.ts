import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { BOSSES } from "../shared/bosses";
import { soreLoser } from "../shared/speaker";
import { checkScript, pickExhibits, templateScript, type Exhibit } from "../shared/interview";
import { describe } from "../shared/outfit";
import { rantFacts, rantPrompt } from "../shared/rantPrompt";
import { ask, hasAssemblyAI } from "./lib/assemblyai";
import { report } from "./reports";

const WRITER = process.env.WRITER_MODEL ?? "qwen3.5-4b-32k-fast";

/** What the winner of a match really hit with. Words that were dodged do not count. */
async function blows(ctx: Pick<QueryCtx, "db">, duelId: Id<"duels">, winner: number): Promise<Exhibit[]> {
  const casts = await ctx.db.query("casts").withIndex("by_duel", (q) => q.eq("duelId", duelId)).take(200);
  return casts.flatMap((c) => {
    if (!c.recipe || (c.worth?.side !== "foe" && c.recipe.boost !== "fly")) return [];
    const damage = c.damageBySeat?.[winner] ?? ((c.holder ?? c.seat) === winner ? Math.round(-c.landed) : 0);
    return damage > 0 || (c.final && c.seat === winner) ? [{ name: c.recipe.name, damage, verdict: "", final: c.final }] : [];
  });
}

/** The evidence: only what the fight log says was used against this loser. */
export const evidence = internalQuery({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }) => {
    const interview = await ctx.db.get("interviews", interviewId);
    if (!interview) throw new Error("Interview is gone");
    const { runId, bossId, duelId, loser, nickname } = interview;
    if (duelId && loser) {
      const duel = await ctx.db.get("duels", duelId);
      const winner = duel?.players[duel.winner ?? 0];
      return { speaker: soreLoser(loser.nickname, loser.outfit), nickname, exhibits: pickExhibits(await blows(ctx, duelId, duel?.winner ?? 0)), clothes: winner ? describe(winner.outfit) : "" };
    }
    if (!runId || !bossId) throw new Error("Nobody to interview");
    const shots = await ctx.db.query("shots").withIndex("by_run", (q) => q.eq("runId", runId)).take(200);
    const exhibits: Exhibit[] = shots.filter((s) => s.bossId === bossId && s.damage > 0).map((s) => ({ name: s.recipe.name, damage: s.damage, verdict: s.verdict, final: s.final }));
    const run = await ctx.db.get("runs", runId);
    const { id, name, persona } = BOSSES[bossId];
    return { speaker: { id, name, persona }, nickname, exhibits: pickExhibits(exhibits), clothes: run?.outfit ? describe(run.outfit) : "" };
  },
});

/** Writes the rant. The writer points at weapons by number and code fills in the names, see shared/interview.ts. */
export const write = internalAction({
  args: { interviewId: v.id("interviews") },
  handler: async (ctx, { interviewId }): Promise<void> => {
    const { speaker, nickname, exhibits, clothes } = await ctx.runQuery(internal.script.evidence, { interviewId });
    for (let attempt = 0; attempt < 2 && exhibits.length > 0 && hasAssemblyAI(); attempt++) {
      try {
        const text = await ask({ model: WRITER, system: rantPrompt(speaker, nickname, clothes), user: rantFacts(exhibits), maxTokens: 200, temperature: 0.7, timeoutMs: 8000 });
        const checked = checkScript(text.split("\n"), exhibits, speaker, clothes);
        if (checked.ok) {
          await ctx.runMutation(internal.script.keep, { interviewId, lines: checked.lines, mentioned: checked.mentioned, writer: "ai" });
          return;
        }
        console.warn(`script rejected: ${checked.why}`);
      } catch (error) {
        await report(ctx, "interview script", error);
      }
    }
    await ctx.runMutation(internal.script.keep, { interviewId, lines: templateScript(exhibits, speaker), mentioned: exhibits.slice(0, 2).map((e) => e.name), writer: "template" });
  },
});

export const keep = internalMutation({
  args: { interviewId: v.id("interviews"), lines: v.array(v.string()), mentioned: v.array(v.string()), writer: v.union(v.literal("ai"), v.literal("template")) },
  handler: async (ctx, { interviewId, ...script }) => {
    await ctx.db.patch("interviews", interviewId, { ...script, stage: "voicing" });
  },
});
