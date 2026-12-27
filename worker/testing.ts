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
