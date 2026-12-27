import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Database } from "./sync";

/** The database of the real thing is SQLite too: the same SQL runs here, on the same schema. */
export function sqlite(): { db: Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  raw.exec(readFileSync(new URL("../migrations/0001_copies.sql", import.meta.url), "utf8"));
  const db: Database = {
    prepare: (sql) => ({
      bind: (...values) => ({
        first: async <T,>() => (raw.prepare(sql).get(...values) as T | undefined) ?? null,
        run: async () => ({ meta: { changes: Number(raw.prepare(sql).run(...values).changes) } }),
      }),
    }),
  };
  return { db, raw };
}

/** The same database a short trip away, as D1 is: while one request waits for its answer, others go on. */
export function distant(db: Database, ms = 2): Database {
  const trip = () => new Promise((resolve) => setTimeout(resolve, ms));
  return {
    prepare: (sql) => ({
      bind: (...values) => {
        const there = db.prepare(sql).bind(...values);
        const travel = async <T,>(ask: () => Promise<T>) => {
          await trip();
          const answer = await ask();
          await trip();
          return answer;
        };
        return { first: <T,>() => travel(() => there.first<T>()), run: () => travel(() => there.run()) };
      },
    }),
  };
}
