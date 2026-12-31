import { useEffect, useMemo, useRef, useState } from "react";
import { bookPages, CHAPTERS, type Chapter, type Page } from "../../shared/book";
import { COMBOS, AFTER } from "../../shared/reasons";
import { ELEMENT_COLOR } from "../engine/gfx/palette";
import { found } from "../engine/found";
import { Icon } from "./Icon";

interface Props {
  /** Says the word: in the training that runs, or in a new one. */
  onTry(word: string): void;
  onBack(): void;
}

const PAGES = bookPages();
const ALL = "All";
/** Two attacks after each other, as words somebody can say. */
const RECIPES = COMBOS.map((c) => ({ ...c, first: PAGES.find((p) => p.opens === c.next && p.chapter === "Elements")?.word ?? AFTER[c.on[0]!].title, second: c.say[0]! }));

function Card({ page, known, onTry }: { page: Page; known: boolean; onTry(word: string): void }) {
  return (
    <li className={known ? "is-found" : ""} style={{ "--c": page.el === "none" ? "#d9c7a4" : ELEMENT_COLOR[page.el] } as React.CSSProperties}>
      <button onClick={() => onTry(page.word)} aria-label={`Try ${page.word}`}>
        <strong>{page.word}</strong>
        <span className="cost"><Icon name="drop" />{page.cost}</span>
        <em>{page.after}</em>
        <small>{page.tells}</small>
        {page.opens && <i>Then {page.opens}</i>}
      </button>
    </li>
  );
}

/** Every attack with a scene of its own, for whoever does not know what to say. One tap tries it on the dummy. */
export function Book({ onTry, onBack }: Props) {
  const [chapter, setChapter] = useState<Chapter | typeof ALL>(ALL);
  const [text, setText] = useState("");
  const known = useMemo(found, []);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onBack]);

  const want = text.trim().toLowerCase();
  const list = PAGES.filter((p) => (chapter === ALL || p.chapter === chapter) && (!want || `${p.word} ${p.after} ${p.el} ${p.chapter}`.toLowerCase().includes(want)));
  const count = PAGES.filter((p) => known.has(p.id)).length;
  return (
    <section className="book" aria-labelledby="book-title">
      <header>
        <h2 id="book-title">Attack book</h2>
        <p>{count ? <><b>{count}</b> of {PAGES.length} said so far.</> : `${PAGES.length} ideas to start with.`} Any other words work too.</p>
        <button className="btn btn-main btn-small" ref={close} onClick={onBack}>Close</button>
      </header>
      <div className="book-tools">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search" aria-label="Search attacks" spellCheck={false} maxLength={30} />
        <div role="group" aria-label="Kind of attack">
          {[ALL, ...CHAPTERS].map((c) => <button key={c} className="chip" aria-pressed={c === chapter} onClick={() => setChapter(c as Chapter | typeof ALL)}>{c}</button>)}
        </div>
      </div>
      <div className="book-body">
        {chapter === ALL && !want && (
          <ul className="book-combos" aria-label="Combos">
            {RECIPES.map((c) => (
              <li key={c.title} style={{ "--c": c.color } as React.CSSProperties}>
                <strong>{c.title}</strong>
                <span><button onClick={() => onTry(c.first)}>{c.first}</button> then <button onClick={() => onTry(c.second)}>{c.second}</button></span>
                <small>{Math.round((c.force - 1) * 100)}% more damage</small>
              </li>
            ))}
          </ul>
        )}
        <ul className="book-pages">{list.map((p) => <Card key={p.id} page={p} known={known.has(p.id)} onTry={onTry} />)}</ul>
        {!list.length && <p className="book-none">Not in the book. <button onClick={() => onTry(text)}>Try "{text.trim()}" anyway</button></p>}
      </div>
    </section>
  );
}
