import type { Day, Days } from "../domain/model.ts";
import {
  JournalError,
  MAX_JOURNAL_BYTES,
  validDate,
  validDay,
  validMonth,
  validRevision,
} from "./journal-schema.ts";

interface Statement {
  bind(...values: (string | number)[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface JournalDB {
  prepare(query: string): Statement;
}

export class JournalStore {
  private readonly db: JournalDB;
  private readonly owner: string;

  constructor(db: JournalDB, owner: string) {
    this.db = db;
    this.owner = owner;
  }

  get journalId(): string {
    return this.owner;
  }

  async read(from: string, to: string) {
    if (
      !validDate(from) ||
      !validDate(to) ||
      from > to ||
      Date.parse(to) - Date.parse(from) > 365 * 86_400_000
    ) {
      throw new JournalError(400, "Choose a date range of up to 366 days.");
    }
    // One snapshot for both the selected records and their global concurrency token.
    const { results } = await this.db
      .prepare(
        `
      SELECT key, document, revision FROM journal_records
      WHERE owner = ?1 AND ((key BETWEEN ?2 AND ?3) OR (key BETWEEN ?4 AND ?5))
      UNION ALL
      SELECT NULL, NULL, COALESCE(MAX(revision), 0) FROM journal_records WHERE owner = ?1
    `,
      )
      .bind(this.owner, "d:" + from, "d:" + to, "g:" + from.slice(0, 7), "g:" + to.slice(0, 7))
      .all<{ key: string | null; document: string | null; revision: number }>();
    const days: Days = {};
    const goals: Record<string, number> = {};
    let revision = 0;
    for (const row of results) {
      if (row.key === null) revision = row.revision;
      else if (row.document !== null) {
        const key = row.key.slice(2);
        if (row.key.startsWith("d:")) days[key] = JSON.parse(row.document) as Day;
        else goals[key] = JSON.parse(row.document) as number;
      }
    }
    return { days, goals, revision };
  }

  async saveDay(date: string, day: Day, revision: number) {
    if (!validDate(date) || !validDay(day)) throw new JournalError(400, "Invalid journal day.");
    return this.save("d:" + date, JSON.stringify(day), revision);
  }

  async saveGoal(month: string, goal: number, revision: number) {
    if (!validMonth(month) || !Number.isFinite(goal) || goal < 1 || goal > Number.MAX_SAFE_INTEGER)
      throw new JournalError(400, "Invalid monthly weight goal.");
    return this.save("g:" + month, JSON.stringify(goal), revision);
  }

  private async save(key: string, document: string, revision: number) {
    if (!validRevision(revision)) throw new JournalError(400, "Invalid revision.");
    if (new TextEncoder().encode(document).length > MAX_JOURNAL_BYTES)
      throw new JournalError(413, "This journal day is too large.");
    // Check and write in one SQLite statement. Writers on different devices or
    // in ChatGPT cannot overwrite an edit made after the snapshot they read.
    const result = await this.db
      .prepare(
        `
      INSERT INTO journal_records (owner, key, document, revision)
      SELECT ?1, ?2, ?3, ?4 + 1
      WHERE ?4 = (SELECT COALESCE(MAX(revision), 0) FROM journal_records WHERE owner = ?1)
      ON CONFLICT(owner, key) DO UPDATE SET document = excluded.document, revision = excluded.revision
    `,
      )
      .bind(this.owner, key, document, revision)
      .run();
    if (result.meta.changes !== 1)
      throw new JournalError(409, "The journal has changed. Reload before saving.");
    return { revision: revision + 1 };
  }
}
