import { useMutation, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Hud } from "../engine/state";
import type { Id } from "../../convex/_generated/dataModel";
import { me } from "../net/backend";

/** The fighter's side of the crowd: opens a room, reports the score after each hit, and lists what people are yelling. */
export function useCrowd(hud: Pick<Hud, "phase" | "bossId" | "hp" | "bossHp" | "bossHpMax">, nickname: string, duelId: Id<"duels"> | null) {
  const [code, setCode] = useState<string | null>(null);
  const open = useMutation(api.crowd.open);
  const report = useMutation(api.crowd.report);
  const incoming = useQuery(api.crowd.incoming, code ? { me } : "skip");
  const people = useQuery(api.presence.headcount, code ? { code } : "skip") ?? 0;

  const bossHealth = Math.round((hud.bossHp / hud.bossHpMax) * 100) / 100;
  const health = hud.hp / 100;
  useEffect(() => {
    if (!code) return;
    const t = setTimeout(() => void report({ me, phase: hud.phase, bossId: hud.bossId, bossHealth, health, ...(duelId ? { duelId } : {}) }).catch(() => null), 200);
    return () => clearTimeout(t);
  }, [code, report, hud.phase, hud.bossId, bossHealth, health, duelId]);

  return {
    code,
    people,
    shouts: incoming?.shouts ?? [],
    invite: async () => {
      const made = code ?? (await open({ me, nickname }).catch(() => null));
      setCode(made);
      return made && `${location.origin}/crowd/${made}`;
    },
  };
}
