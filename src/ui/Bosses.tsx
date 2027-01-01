import { card } from "../assets";
import { useEffect } from "react";
import { BOSS_ORDER, BOSSES, type BossId } from "../../shared/bosses";

interface Props {
  /** On its way here. */
  coming: BossId | null;
  /** The download broke off. */
  failed: boolean;
  onPick(id: BossId): void;
  onBack(): void;
}
/** What the player is in for, as three words would say it. */
const LEVEL: Record<BossId, string> = { rustalot: "Hard", soup: "Harder", champion: "Brutal" };

/** Three giants, and the player chooses one. */
export function Bosses({ coming, failed, onPick, onBack }: Props) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);
  return (
    <section className="card lobby bosses" aria-labelledby="bosses-title">
      <h2 id="bosses-title">Choose your boss</h2>
      <p className="card-sub">Nobody dodges a <b className="sure">violet</b> attack: parry it to soften it, or hit hard to stop it. Lost health never comes back.</p>
      <div className="boss-list">
        {BOSS_ORDER.map((id) => (
          <button key={id} className={`mode boss-${id}`} data-boss={id} onClick={() => onPick(id)} disabled={coming !== null}>
            <img src={card(id)} alt="" draggable={false} />
            <span><b>{BOSSES[id].name}</b><small>{coming === id ? "On the way" : LEVEL[id]}</small></span>
          </button>
        ))}
      </div>
      {failed && <p className="boss-fail" role="alert">This boss did not arrive. Check your connection and try again.</p>}
      <p className="card-links"><button onClick={onBack}>Back</button></p>
    </section>
  );
}
