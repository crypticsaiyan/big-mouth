export type Row = { _id: string; _creationTime: number } & Record<string, unknown>;
type Table = Map<string, Row>;

interface Range {
  eq(field: string, value: unknown): Range;
  gt(field: string, value: number): Range;
  gte(field: string, value: number): Range;
  lt(field: string, value: number): Range;
}

/** The part of a Convex query that the rules of a match use. An index is only a filter here: a match has a few hundred rows. */
class Look {
  private tests: ((row: Row) => boolean)[] = [];
  private newestFirst = false;
  constructor(private rows: () => Iterable<Row>) {}

  withIndex(_: string, range?: (q: Range) => unknown): this {
    const is = (test: (row: Row) => boolean) => (this.tests.push(test), q);
    const q: Range = {
      eq: (f, value) => is((r) => r[f] === value),
      gt: (f, value) => is((r) => (r[f] as number) > value),
      gte: (f, value) => is((r) => (r[f] as number) >= value),
      lt: (f, value) => is((r) => (r[f] as number) < value),
    };
    range?.(q);
    return this;
  }
  order(way: "asc" | "desc"): this {
    this.newestFirst = way === "desc";
    return this;
  }
  private found(): Row[] {
    const rows = [...this.rows()].filter((r) => this.tests.every((t) => t(r)));
    return this.newestFirst ? rows.reverse() : rows;
  }
  take = async (most: number): Promise<Row[]> => structuredClone(this.found().slice(0, most));
  collect = (): Promise<Row[]> => this.take(Infinity);
  first = async (): Promise<Row | null> => (await this.take(1))[0] ?? null;
  unique = this.first;
  async *[Symbol.asyncIterator](): AsyncGenerator<Row> {
    for (const row of this.found()) yield structuredClone(row);
  }
}

/** Rows in memory with the methods of `ctx.db`. Every row that goes in or out is a copy, as on the server. */
export class Store {
  private tables = new Map<string, Table>();
  private clock = 0;
  private count = 0;

  private table(name: string): Table {
    let table = this.tables.get(name);
    if (!table) this.tables.set(name, (table = new Map()));
    return table;
  }
  get = async (table: string, id: string): Promise<Row | null> => structuredClone(this.table(table).get(id) ?? null);
  query = (table: string): Look => new Look(() => this.table(table).values());

  insert = async (table: string, value: Record<string, unknown>): Promise<string> => {
    const _id = `${HOME}${table}-${++this.count}-${Math.random().toString(36).slice(2, 10)}`;
    // No two rows are born in the same moment, so the order of birth is always clear.
    this.clock = Math.max(this.clock + 0.001, Date.now());
    this.write(table, { ...value, _id, _creationTime: this.clock });
    return _id;
  };
  patch = async (table: string, id: string, change: Record<string, unknown>): Promise<void> => {
    const row = this.table(table).get(id);
    if (!row) throw new Error(`No ${table} ${id}`);
    this.write(table, { ...row, ...change });
  };
  delete = async (table: string, id: string): Promise<void> => void this.table(table).delete(id);

  private write(table: string, row: Row): void {
    // Undefined takes a field away.
    this.table(table).set(row._id, structuredClone(Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined))) as Row);
  }

  /** Rows never change in place, so a copy of the lists is enough to go back to. */
  mark(): () => void {
    const before = [...this.tables].map(([name, rows]) => [name, new Map(rows)] as const);
    return () => (this.tables = new Map(before));
  }
  clear(...names: string[]): void {
    for (const name of names) this.tables.delete(name);
  }
  /** Only this match, and what belongs to none. */
  keep(duelId: string): void {
    for (const [name, rows] of this.tables) for (const [id, row] of rows) if (name === "duels" ? id !== duelId : row.duelId !== undefined && row.duelId !== duelId) rows.delete(id);
  }
  dump = (): [string, Row[]][] => [...this.tables].map(([name, rows]) => [name, [...rows.values()]]);
  load(tables: [string, Row[]][]): void {
    this.tables = new Map(tables.map(([name, rows]) => [name, new Map(rows.map((r) => [r._id, r]))]));
    this.count = tables.reduce((n, [, rows]) => n + rows.length, 0);
    this.clock = Math.max(0, ...tables.flatMap(([, rows]) => rows.map((r) => r._creationTime)));
  }
}

/** Every id from here begins with this, and none from the server does. */
export const HOME = "home-";
