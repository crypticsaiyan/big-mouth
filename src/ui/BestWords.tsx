import type { DuelHud } from "../engine/state";

/** The five hardest hits, with the biggest first. */
export function BestWords({ spent, rival }: { spent: DuelHud["spent"]; rival?: string }) {
  const best = spent.filter((w) => w.hurt > 0 && !w.final && (w.mine || rival !== undefined)).sort((a, b) => b.hurt - a.hurt).slice(0, 5);
  const top = Math.max(1, best[0]?.hurt ?? 1);
  if (!best.length) return null;
  const list = (
    <ol>
      {best.map((w, i) => (
        <li key={w.key} style={{ animationDelay: `${0.15 + i * 0.12}s` }} className={w.mine ? "" : "is-rival"}>
          <span>{w.name}{rival !== undefined ? <em>{w.mine ? "you" : rival}{w.worldFirst && ", world first"}</em> : w.worldFirst && <em>World first</em>}</span>
          <i style={{ width: `${Math.max(6, (w.hurt / top) * 88)}%` }} />
          <b>{w.hurt}</b>
        </li>
      ))}
    </ol>
  );
  return rival === undefined ? <div><h3>Your best words</h3>{list}</div> : list;
}
