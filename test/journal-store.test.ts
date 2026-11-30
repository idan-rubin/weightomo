import assert from "node:assert/strict";
import { test } from "node:test";
import { database } from "./helpers/journal-database.ts";
import { JournalStore } from "../src/server/journal.ts";
import {
  validActivityTimestamp,
  validDate,
  validDay,
  validTimeZone,
} from "../src/server/journal-schema.ts";
import { createSiteWorker } from "../src/server/worker.ts";

const worker = createSiteWorker({
  "/home.html": ["text/html", "homepage"],
  "/index.html": ["text/html", "journal"],
});
const origin = "https://journal.example.chatgpt.site";
const date = "2024-02-29";
const period = "/api/journal?from=2024-02-01&to=2024-02-29";

function request(
  path: string,
  owner: string | null,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  const identity: Record<string, string> = owner
    ? {
        "oai-authenticated-user-id": owner,
        "oai-authenticated-user-email": owner + "@example.invalid",
      }
    : {};
  return new Request(origin + path, {
    method: body === undefined ? "GET" : "PUT",
    headers: { ...identity, Origin: origin, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test("authenticated journal persists across visits, preserves zero and scopes records, goals and revisions", async () => {
  const env = { DB: database() };
  const read = (owner: string, path = period) =>
    worker.fetch(request(path, owner), env).then((r) => r.json());
  const update = (owner: string, body: Record<string, unknown>) =>
    worker.fetch(request("/api/journal", owner, { journalId: owner, ...body }), env);
  assert.deepEqual(await read("a"), { days: {}, goals: {}, revision: 0, journalId: "a" });
  const day = { steps: 0, notes: [{ theme: "Check-in", time: "", text: "A saved note." }] };
  assert.equal((await update("a", { revision: 0, date, day })).status, 200);
  assert.equal((await update("a", { revision: 1, month: "2024-02", goal: 144 })).status, 200);
  assert.equal((await update("a", { revision: 1, date, day: { steps: 5 } })).status, 409);
  assert.deepEqual(await read("a"), {
    days: { [date]: day },
    goals: { "2024-02": 144 },
    revision: 2,
    journalId: "a",
  });
  assert.deepEqual(await read("a", "/api/journal?from=2024-03-01&to=2024-03-03"), {
    days: {},
    goals: {},
    revision: 2,
    journalId: "a",
  });
  assert.deepEqual(await read("b"), { days: {}, goals: {}, revision: 0, journalId: "b" });
  assert.equal((await update("b", { revision: 0, journalId: "a", date, day })).status, 409);
  assert.equal((await update("b", { revision: 0, date, day: { burn: 0 } })).status, 200);
  assert.deepEqual(await read("a"), {
    days: { [date]: day },
    goals: { "2024-02": 144 },
    revision: 2,
    journalId: "a",
  });
});

test("concurrent writes to one version have a single winner", async () => {
  const store = new JournalStore(database(), "a");
  const writes = await Promise.allSettled([
    store.saveDay(date, { steps: 9 }, 0),
    store.saveDay(date, { steps: 10 }, 0),
  ]);
  assert.equal(writes.filter((w) => w.status === "fulfilled").length, 1);
  assert.equal((await store.read(date, date)).revision, 1);
});

test("journal fails closed for guests, missing storage, other origins and oversized writes", async () => {
  const env = { DB: database() };
  assert.equal(await (await worker.fetch(request("/", null))).text(), "homepage");
  assert.equal(await (await worker.fetch(request("/index.html", null))).text(), "homepage");
  const redirect = await worker.fetch(request("/journal", null));
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "/signin-with-chatgpt?return_to=%2Fjournal");
  assert.equal(await (await worker.fetch(request("/journal/", "a"))).text(), "journal");
  for (const req of [request(period, null), request("/api/journal", null, {})]) {
    const response = await worker.fetch(req, env);
    assert.equal(response.status, 401);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  }
  assert.equal((await worker.fetch(request(period, "a"))).status, 503);
  assert.equal(
    (
      await worker.fetch(
        request("/api/journal", "a", {}, { Origin: "https://elsewhere.example" }),
        env,
      )
    ).status,
    403,
  );
  assert.equal(
    (await worker.fetch(request("/api/journal", "a", {}, { "Content-Type": "text/plain" }), env))
      .status,
    415,
  );
  assert.equal(
    (await worker.fetch(request("/api/journal", "a", { value: "a".repeat(131072) }), env)).status,
    413,
  );
  assert.equal(
    (await worker.fetch(request("/api/journal?from=2024-01-01&to=2025-01-01", "a"), env)).status,
    400,
  );
  assert.equal(
    (
      await worker.fetch(
        request("/api/journal", "a", { date, day: { weight: "100" }, revision: 0, journalId: "a" }),
        env,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await worker.fetch(
        request("/api/journal", "a", { date, day: {}, owner: "b", revision: 0, journalId: "a" }),
        env,
      )
    ).status,
    400,
  );
});

test("validate calendar dates, finite readings, individual notes and identifiable watch snapshots", () => {
  assert.equal(validDate("2024-02-29"), true);
  assert.equal(validDate("2024-02-30"), false);
  assert.equal(validDay({ burn: Infinity }), false);
  assert.equal(validDay({ burn: 0, steps: 0, km: null }), true);
  assert.equal(validDay({ timeOff: "Sick" }), true);
  assert.equal(validDay({ timeOff: null }), true);
  assert.equal(validDay({ timeOff: true }), false);
  assert.equal(validDay({ timeOff: " " }), false);
  assert.equal(
    validDay({
      notes: [
        { id: "x", time: "", theme: "Check-in", text: "One" },
        { id: "x", time: "", theme: "Check-in", text: "Two" },
      ],
    }),
    false,
  );
  assert.equal(validDay({ entries: [{ time: "", label: "Example", kcal: -1 }] }), false);
  assert.equal(validActivityTimestamp("2024-02-29T13:15:01.000Z"), true);
  assert.equal(validActivityTimestamp("2024-02-30T13:15:01.000Z"), false);
  assert.equal(validTimeZone("America/New_York"), true);
  assert.equal(validTimeZone("Invalid/Region"), false);
  assert.equal(validDay({ activityCapturedAt: "2024-02-29T13:15:01.000Z" }), false);
  assert.equal(
    validDay({ activityCapturedAt: "2024-02-29T13:15:01.000Z", activityTimeZone: "UTC", burn: 0 }),
    true,
  );
});
