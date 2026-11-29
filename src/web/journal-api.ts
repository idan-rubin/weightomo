import type { Day, Days } from "../domain/model.ts";

export interface JournalSnapshot {
  journalId: string;
  days: Days;
  goals: Record<string, number>;
  revision: number;
}

export class JournalRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestJournal(
  path: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<unknown> {
  const response = await fetcher(path, {
    ...init,
    credentials: "same-origin",
    mode: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json", ...init.headers },
  });
  if (!response.ok) {
    const message =
      response.status === 401
        ? "Sign in to open your journal."
        : response.status === 409
          ? "Your journal changed. Reload the latest entries before saving."
          : "Your journal is unavailable. Please try again.";
    throw new JournalRequestError(response.status, message);
  }
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new JournalRequestError(502, "The journal returned an unexpected response.");
  return response.json();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export async function loadJournal(
  from: string,
  to: string,
  fetcher = fetch,
): Promise<JournalSnapshot> {
  const params = new URLSearchParams({ from, to });
  const data = await requestJournal("/api/journal?" + params, {}, fetcher);
  if (
    !isRecord(data) ||
    !validRevision(data.revision) ||
    typeof data.journalId !== "string" ||
    !data.journalId ||
    !isRecord(data.days) ||
    !isRecord(data.goals) ||
    !Object.entries(data.days).every(
      ([date, day]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= from && date <= to && isRecord(day),
    ) ||
    !Object.entries(data.goals).every(
      ([month, goal]) =>
        /^\d{4}-\d{2}$/.test(month) && typeof goal === "number" && Number.isFinite(goal),
    )
  ) {
    throw new JournalRequestError(502, "The journal returned invalid entries.");
  }
  return {
    journalId: data.journalId,
    days: data.days as Days,
    goals: data.goals as Record<string, number>,
    revision: data.revision,
  };
}

export async function saveJournal(
  change: { date: string; day: Day } | { month: string; goal: number },
  revision: number,
  journalId: string,
  fetcher = fetch,
): Promise<number> {
  const data = await requestJournal(
    "/api/journal",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...change, revision, journalId }),
    },
    fetcher,
  );
  if (!isRecord(data) || !validRevision(data.revision)) {
    throw new JournalRequestError(502, "The journal did not confirm the save.");
  }
  return data.revision;
}
