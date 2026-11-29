import assert from "node:assert/strict";
import { test } from "node:test";
import { loadJournal, saveJournal, JournalRequestError } from "../src/web/journal-api.ts";

test("read a private date range and preserve a measured zero alongside missing days", async () => {
  const day = "2024-03-02";
  const snapshot = {
    revision: 4,
    journalId: "test-owner",
    goals: {},
    days: { [day]: { steps: 0 } },
  };
  assert.deepEqual(
    await loadJournal("2024-03-01", day, async (url, init) => {
      assert.equal(url, "/api/journal?from=2024-03-01&to=2024-03-02");
      assert.equal(init?.credentials, "same-origin");
      assert.equal(init?.cache, "no-store");
      return Response.json(snapshot);
    }),
    snapshot,
  );
});

test("login pages and storage failures cannot become empty personal journals", async () => {
  for (const response of [
    new Response("<html>Sign in</html>"),
    Response.json({}, { status: 503 }),
    Response.json({ days: [], goals: {}, revision: 0 }),
  ]) {
    await assert.rejects(
      loadJournal("2024-03-01", "2024-03-01", async () => response),
      JournalRequestError,
    );
  }
});

test("save the revision that was edited and surface conflicts", async () => {
  const change = { date: "2024-03-02", day: { steps: 0 } };
  await assert.rejects(
    saveJournal(change, 4, "test-owner", async (_url, init) => {
      assert.deepEqual(JSON.parse(String(init?.body)), {
        ...change,
        revision: 4,
        journalId: "test-owner",
      });
      return Response.json({}, { status: 409 });
    }),
    (err: unknown) => err instanceof JournalRequestError && err.status === 409,
  );
});
