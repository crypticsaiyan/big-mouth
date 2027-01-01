import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { PAGE } from "../../shared/duel";
import type { Word } from "../engine/duel/types";
import type { Server } from "./duelLine";

/** Pages from before this round that stay open, for words that are still in the air, and the most that are open at once. */
const BEFORE = 6, MOST = 150;

/**
 * The words of a match, collected from small pages. Whatever happens to a word sends only its own page again. The next pages
 * are open before anybody says a word for them, so a new word never waits for a question.
 */
export class Pages {
  private open = new Map<number, { read(): Word[] | undefined; close(): void }>();
  private last = -1;

  constructor(private server: Server, private duelId: Id<"duels">, private onWords: () => void) {}

  /** `said` words so far, and this round began on page `opens`. `ahead` is how many more pages to keep open. */
  follow(said: number, opens: number, ahead: number): void {
    this.last = Math.ceil(said / PAGE) - 1;
    const first = Math.max(0, opens - BEFORE, this.last - MOST);
    for (let n = first; n <= Math.max(0, this.last + ahead); n++) {
      if (this.open.has(n)) continue;
      const watch = this.server.watchQuery(api.duelWords.page, { duelId: this.duelId, page: n });
      this.open.set(n, { read: () => watch.localQueryResult() as Word[] | undefined, close: watch.onUpdate(() => this.onWords()) });
    }
    for (const [n, page] of this.open) {
      if (n >= first) continue;
      page.close();
      this.open.delete(n);
    }
  }

  /** Oldest first. Null while a page with words on it has not arrived. */
  words(): Word[] | null {
    const words: Word[] = [];
    if (this.last < 0 && !this.open.size) return null;
    for (const [n, page] of [...this.open].sort(([a], [b]) => a - b)) {
      const read = page.read();
      if (!read && n <= this.last) return null;
      if (read) words.push(...read);
    }
    return words;
  }

  close(): void {
    for (const page of this.open.values()) page.close();
    this.open.clear();
  }
}
