import type { MutationCtx, QueryCtx } from "../_generated/server";

/** Counter rows, bumped in the same transaction as the thing they count. */
export async function bump(ctx: MutationCtx, name: string, by = 1): Promise<number> {
  const row = await ctx.db
    .query("totals")
    .withIndex("by_name", (q) => q.eq("name", name))
    .unique();
  if (!row) {
    await ctx.db.insert("totals", { name, value: by });
    return by;
  }
  await ctx.db.patch("totals", row._id, { value: row.value + by });
  return row.value + by;
}

export async function total(ctx: QueryCtx, name: string): Promise<number> {
  return (
    (
      await ctx.db
        .query("totals")
        .withIndex("by_name", (q) => q.eq("name", name))
        .unique()
    )?.value ?? 0
  );
}
