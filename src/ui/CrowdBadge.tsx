import { useState } from "react";

/** One tap makes the room and copies the link. After that it shows how many people are yelling. */
export function CrowdBadge({ code, people, invite }: { code: string | null; people: number; invite(): Promise<string | null> }) {
  const [note, setNote] = useState("");
  const press = async () => {
    const link = await invite();
    if (!link) return setNote("Crowd is offline");
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Big Mouth", text: "Yell weapons at my boss fight", url: link });
      else await navigator.clipboard.writeText(link);
      setNote("Link copied");
    } catch {
      setNote(link);
    }
    setTimeout(() => setNote(""), 2600);
  };
  return (
    <button className="chip chip-crowd" onPointerDown={(e) => e.preventDefault()} onClick={() => void press()} title="Friends open the link on a phone and yell weapons for you to catch">
      {note || (code ? `Crowd ${code}: ${people}` : "Invite a crowd")}
    </button>
  );
}
