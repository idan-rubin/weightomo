import assert from "node:assert/strict";
import { test } from "node:test";
import { handleJournalMcp, type JournalMcpStore } from "../src/server/mcp.ts";
import { JournalError } from "../src/server/journal-schema.ts";
import type { Day, Days } from "../src/domain/model.ts";

const date = "2024-01-02";
function memoryStore(initial: Day = {}, journalId = "reader-a"): JournalMcpStore {
  const days: Days = Object.keys(initial).length ? { [date]: initial } : {};
  let revision = 0;
  return {
    journalId,
    async read() {
      return { days: structuredClone(days), goals: {}, revision };
    },
    async saveDay(key, day, expected) {
      if (expected !== revision) throw new JournalError(409, "Concurrent write.");
      days[key] = structuredClone(day);
      return { revision: ++revision };
    },
  };
}
function request(method: string, params?: unknown, origin?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (origin) headers.set("Origin", origin);
  return new Request("https://test.example.chatgpt.site/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}
async function invoke(store: JournalMcpStore, name: string, args: unknown) {
  const response = await handleJournalMcp(request("tools/call", { name, arguments: args }), store);
  assert.equal(response.status, 200);
  return (await response.json()).result;
}
function update(store: JournalMcpStore, revision: number, patch: unknown) {
  return invoke(store, "update_journal_day", { journalId: store.journalId, date, revision, patch });
}

test("MCP discovery exposes schemas; calls require a request-scoped identity and same-origin browser requests", async () => {
  const discover = await handleJournalMcp(request("server/discover"), null);
  assert.deepEqual((await discover.json()).result.supportedVersions, ["2026-07-28"]);
  const list = await handleJournalMcp(request("tools/list"), null);
  assert.deepEqual(
    (await list.json()).result.tools.map((tool: { name: string }) => tool.name),
    ["get_journal", "update_journal_day"],
  );
  assert.equal(
    (
      await handleJournalMcp(
        request("tools/call", { name: "get_journal", arguments: { from: date, to: date } }),
        null,
      )
    ).status,
    401,
  );
  assert.equal(
    (await handleJournalMcp(request("tools/call", {}, "https://different.example"), memoryStore()))
      .status,
    403,
  );
  assert.match(list.headers.get("Cache-Control") ?? "", /no-store/);
});
test("time off is saved on the day the user names and leaves its other records alone", async () => {
  const store = memoryStore({ weight: 150, mood: "Low" });
  await update(store, 0, { timeOff: "Sick" });
  assert.deepEqual((await store.read(date, date)).days[date], {
    weight: 150,
    mood: "Low",
    timeOff: "Sick",
  });
  const rejected = await update(store, 1, { timeOff: 3 });
  assert.equal(rejected.isError, true);
  assert.deepEqual((await store.read(date, date)).days[date], {
    weight: 150,
    mood: "Low",
    timeOff: "Sick",
  });
});

test("dated patches preserve unrelated records and correct a stable meal/note without accumulating duplicates", async () => {
  const store = memoryStore({
    weight: 150,
    intake: 100,
    intakeLow: 90,
    intakeHigh: 110,
    entries: [{ id: "first", label: "First entry", time: "", kcal: 100 }],
  });
  const note = { id: "n1", time: "", theme: "Check-in", text: "A saved response." };
  const meal = { id: "second", label: "Second entry", time: "", kcal: 50 };
  assert.deepEqual(
    (await update(store, 0, { intake: 150, entries: [meal], notes: [note] })).structuredContent,
    { revision: 1 },
  );
  assert.ok((await update(store, 0, { intake: 150, entries: [meal], notes: [note] })).isError);
  assert.deepEqual(
    (
      await update(store, 1, {
        intake: 130,
        entries: [{ ...meal, kcal: 30 }],
        notes: [{ ...note, text: "Corrected response." }],
      })
    ).structuredContent,
    { revision: 2 },
  );
  const result = await invoke(store, "get_journal", { from: date, to: date });
  assert.deepEqual(result.structuredContent.days[date], {
    weight: 150,
    intake: 130,
    entries: [
      { ...meal, kcal: 30 },
      { id: "first", label: "First entry", time: "", kcal: 100 },
    ],
    notes: [{ ...note, text: "Corrected response." }],
  });
});
test("only newer complete HealthSyncy snapshots replace watch metrics; missing becomes unknown, recorded zero survives", async () => {
  const store = memoryStore({ intake: 75 });
  const activityTimeZone = "Etc/UTC";
  const older = {
    activityCapturedAt: "2024-01-02T10:00:00.0000000+00:00",
    activityTimeZone,
    burn: 370,
    steps: 300,
  };
  const newer = {
    activityCapturedAt: "2024-01-02T11:00:00Z",
    activityTimeZone,
    burn: null,
    steps: 0,
  };
  assert.equal((await update(store, 0, older)).structuredContent.revision, 1);
  assert.equal((await update(store, 1, newer)).structuredContent.revision, 2);
  assert.ok((await update(store, 2, older)).isError);
  assert.ok((await update(store, 2, { ...newer, steps: 1 })).isError);
  assert.ok((await update(store, 2, { steps: 1 })).isError);
  assert.ok(
    (await update(store, 2, { ...newer, activityCapturedAt: "2024-02-31T11:00:00Z" })).isError,
  );
  assert.deepEqual((await store.read(date, date)).days[date], {
    intake: 75,
    activityCapturedAt: "2024-01-02T11:00:00.000Z",
    activityTimeZone,
    steps: 0,
  });
});
test("invalid MCP writes leave the journal untouched and callers cannot select another owner", async () => {
  const store = memoryStore();
  for (const patch of [
    {},
    { intake: -1 },
    { weight: null },
    { notes: [{ text: "empty ID", theme: "Feedback", time: "" }] },
    { entries: [{ id: "one", label: "a", kcal: 5, time: "" }] },
    { owner: "someone", intake: 5 },
  ]) {
    assert.equal((await update(store, 0, patch)).isError, true);
  }
  assert.equal(
    (await invoke(store, "get_journal", { from: date, to: date, owner: "other" })).isError,
    true,
  );
  assert.deepEqual(await store.read(date, date), { days: {}, goals: {}, revision: 0 });
});

test("a pending patch cannot cross accounts that have the same revision", async () => {
  const first = memoryStore();
  const second = memoryStore({}, "reader-b");
  const { structuredContent: original } = await invoke(first, "get_journal", {
    from: date,
    to: date,
  });
  assert.equal(original.journalId, first.journalId);
  const result = await invoke(second, "update_journal_day", {
    date,
    revision: original.revision,
    journalId: original.journalId,
    patch: { weight: 150 },
  });
  assert.equal(result.isError, true);
  assert.deepEqual(await second.read(date, date), { days: {}, goals: {}, revision: 0 });
});

test("a chat removal matches stable meal IDs, preserves unitemized intake and can be verified after an interrupted write", async () => {
  const first = { id: "first", label: "One", time: "", kcal: 100 };
  const other = { id: "other", label: "One", time: "", kcal: 120 };
  const store = memoryStore({
    entries: [first, other],
    intake: 270,
    intakeLow: 245,
    intakeHigh: 300,
    closed: true,
    steps: 0,
  });
  const patch = { removeEntryIds: [first.id], intake: 170 };
  assert.equal((await update(store, 0, patch)).structuredContent.revision, 1);
  assert.ok((await update(store, 0, patch)).isError);
  const day = (await store.read(date, date)).days[date];
  assert.deepEqual(day, { entries: [other], intake: 170, closed: true, steps: 0 });
  assert.equal((await update(store, 1, patch)).structuredContent.revision, 1);
  for (const invalid of [
    { removeEntryIds: ["whatever"], intake: 0 },
    { removeEntryIds: [other.id, "missing"], intake: 0 },
    { removeEntryIds: [other.id], intake: null },
    { removeEntryIds: [other.id], intake: 0 },
    { removeEntryIds: [other.id] },
    { removeEntryIds: [other.id, other.id], intake: 50 },
    { removeEntryIds: [], intake: 50 },
    { removeEntryIds: [other.id], intake: 50, entries: [other] },
  ])
    assert.ok((await update(store, 1, invalid)).isError);
  assert.deepEqual((await store.read(date, date)).days[date], day);
});
test("removing the only logged meal can reopen a day with unknown intake", async () => {
  const meal = { id: "only", label: "Meal", time: "", kcal: 50 };
  const store = memoryStore({ entries: [meal], intake: 50, closed: true });
  const patch = { removeEntryIds: [meal.id], intake: null };
  assert.equal((await update(store, 0, patch)).structuredContent.revision, 1);
  assert.deepEqual((await store.read(date, date)).days[date], {
    entries: [],
    intake: null,
    closed: false,
  });
  assert.equal((await update(store, 1, patch)).structuredContent.revision, 1);
});
