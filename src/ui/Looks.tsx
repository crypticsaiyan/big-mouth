import { changeLook, look, LOOK_ORDER, LOOKS } from "../engine/looks/look";

/** Picks the world the show is drawn in. The page opens again in the new one. */
export function Looks() {
  return (
    <fieldset className="looks">
      <legend>Pick a world</legend>
      {LOOK_ORDER.map((id) => (
        <button key={id} type="button" aria-pressed={id === look.id} title={LOOKS[id].line} style={{ backgroundImage: `url(/looks/${id}/card.webp)` }} onClick={() => id !== look.id && changeLook(id)}>
          <span>{LOOKS[id].name}</span>
        </button>
      ))}
    </fieldset>
  );
}
