import assert from "node:assert/strict";

/** Adapt one public site and two sandbox users with fresh, disposable journals. */
export interface JournalContract<Snapshot> {
  homepage(): Promise<Response>;
  guestJournal(): Promise<Response>;
  guestWebRead(): Promise<Response>;
  guestChatRead(): Promise<Response>;
  read(channel: "web" | "chat", user: "a" | "b"): Promise<Snapshot>;
  records(snapshot: Snapshot): readonly string[];
  /** Reuse one stable record ID in each user's journal. Reject on a failed save. */
  write(channel: "web" | "chat", user: "a" | "b", snapshot: Snapshot, text: string): Promise<void>;
}

/** These observations apply equally to a travel stop, a saved note, or another domain record. */
export async function verifyJournalContract<T>(app: JournalContract<T>): Promise<void> {
  assert.equal((await app.homepage()).status, 200);
  const guest = await app.guestJournal();
  assert.ok([302, 303, 307].includes(guest.status));
  assert.match(guest.headers.get("location") ?? "", /sign.?in/i);
  for (const response of [await app.guestWebRead(), await app.guestChatRead()]) {
    assert.equal(response.status, 401);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/i);
  }

  const empty = await app.read("chat", "a");
  assert.deepEqual(app.records(empty), []);
  await app.write("chat", "a", empty, "first");
  const displayed = await app.read("web", "a");
  assert.deepEqual(app.records(displayed), ["first"]);

  const other = await app.read("web", "b");
  assert.deepEqual(app.records(other), []);
  await app.write("web", "b", other, "other account");
  assert.deepEqual(app.records(await app.read("chat", "b")), ["other account"]);
  assert.deepEqual(app.records(await app.read("web", "a")), ["first"]);

  // Both journals have one edit. Switching accounts must invalidate a pending write
  // even when the two revision numbers happen to match.
  for (const channel of ["web", "chat"] as const)
    await assert.rejects(app.write(channel, "b", displayed, "misdirected"));

  await app.write("web", "a", displayed, "private-correction-a17");
  const acknowledged = await app.read("chat", "a");
  assert.deepEqual(app.records(acknowledged), ["private-correction-a17"]);
  await assert.rejects(app.write("chat", "a", displayed, "outdated"));
  assert.deepEqual(app.records(await app.read("web", "a")), ["private-correction-a17"]);
  // A lost response prompts a fresh read. A repeat with the same stable ID keeps one record.
  await app.write("chat", "a", acknowledged, "private-correction-a17");
  assert.deepEqual(app.records(await app.read("web", "a")), ["private-correction-a17"]);
  assert.deepEqual(app.records(await app.read("chat", "b")), ["other account"]);
  assert.doesNotMatch(await (await app.homepage()).text(), /private-correction-a17/);
}
