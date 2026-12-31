import { useSyncExternalStore } from "react";
import type { Hud } from "../engine/state";
import { iconOf, onIcons } from "../engine/weapons/armory-icons";
import { Icon, type IconName } from "./Icon";

type Hands = Pick<Hud, "held" | "near" | "boosts">;

/** What the big button does right now, with fists or with the thing in the hand. */
export function strikeOf({ held }: Pick<Hud, "held">): { name: string; icon: IconName } {
  if (!held) return { name: "Punch", icon: "fist" };
  return held.grip === "wings" ? { name: "Dive", icon: "dive" } : held.grip === "melee" ? { name: "Swing", icon: "sword" } : { name: "Shoot", icon: "gun" };
}
export const flying = ({ held, boosts }: Hands): boolean => held?.grip === "wings" || boosts.some((b) => b.kind === "fly");

/** The thing in the hand, drawn from its own model when it was picked up, and how much is left in it. */
export function Strike({ held }: Pick<Hud, "held">) {
  const url = useSyncExternalStore(onIcons, () => (held ? iconOf(held.name) : undefined));
  return (
    <>
      {url ? <img src={url} alt="" draggable={false} /> : <Icon name={strikeOf({ held }).icon} />}
      {held && <em aria-label={`${held.left} left`}>{held.left}</em>}
    </>
  );
}

/** The four moves of the body with their keys, like the skills of any other fighter. */
export function Actions({ hud, keyName }: { hud: Hands & Pick<Hud, "locked" | "duel">; keyName(code: string): string }) {
  const { held, near, locked } = hud, up = flying(hud);
  const tile = (icon: IconName, name: string, key: string) => <li><span><Icon name={icon} /></span><b>{name}</b><kbd>{key}</kbd></li>;
  return (
    <aside className="actions" aria-label="Moves">
      {held && near ? <p className="prompt"><kbd>{keyName("KeyE")}</kbd>Swap for {near}</p>
        : hud.duel && locked && !held && <p className="prompt">Click the arena to aim</p>}
      <p className="actions-more"><span>Run <kbd>{["KeyW", "KeyA", "KeyS", "KeyD"].map(keyName).join(" ")}</kbd></span><span>{locked ? "Free camera" : "Face rival"} <kbd>{keyName("KeyQ")}</kbd></span></p>
      <ul>
        {tile("jump", up ? "Climb" : "Jump", "Space")}
        {tile("roll", "Roll", "Shift")}
        {tile("shield", "Parry", keyName("KeyF"))}
        <li className="actions-strike" aria-label={held ? `In your hand: ${held.name}, ${held.left} left` : undefined}>
          <span key={held?.name}><Strike held={held} /></span><b>{held?.name ?? "Punch"}</b><kbd>{locked ? keyName("KeyR") : "Click"}</kbd>
        </li>
      </ul>
    </aside>
  );
}
