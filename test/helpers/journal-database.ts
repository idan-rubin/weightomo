import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { JournalDB } from "../../src/server/journal.ts";

export function database(): JournalDB {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(new URL("../../drizzle/0000_weight_journal.sql", import.meta.url), "utf8"),
  );
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      let parameters: Record<string, string | number> = {};
      return {
        bind(...values) {
          parameters = Object.fromEntries(values.map((v, i) => ["?" + (i + 1), v]));
          return this;
        },
        async all<T>() {
          return { results: statement.all(parameters) as T[] };
        },
        async run() {
          return { meta: { changes: Number(statement.run(parameters).changes) } };
        },
      };
    },
  };
}
