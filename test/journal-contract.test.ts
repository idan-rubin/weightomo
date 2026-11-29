import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { collectAssets } from "../scripts/build-worker.ts";
import type { Day, Days } from "../src/domain/model.ts";
import { createSiteWorker } from "../src/server/worker.ts";
import { verifyJournalContract } from "./contract/journal.ts";
import { database } from "./helpers/journal-database.ts";

type User = "a" | "b" | null;
interface Snapshot {
  days: Days;
  revision: number;
  journalId: string;
}

test("weightomo implements the shared website and chat journal contract", async () => {
  const origin = "https://contract.example.chatgpt.site";
  const date = "2024-04-18";
  const readPath = "/api/journal?from=" + date + "&to=" + date;
  const env = { DB: database() };
  const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
  const worker = createSiteWorker(await collectAssets(publicDir));

  function request(user: User, path: string, method = "GET", body?: unknown) {
    const headers = new Headers({ Origin: origin, "Content-Type": "application/json" });
    if (user) {
      headers.set("oai-authenticated-user-id", user);
      headers.set("oai-authenticated-user-email", user + "@example.invalid");
    }
    return worker.fetch(
      new Request(origin + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
    );
  }
  function tool(user: User, name: string, args: object) {
    return request(user, "/mcp", "POST", {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    });
  }
  async function result(response: Response, channel: "web" | "chat") {
    if (!response.ok) throw new Error("HTTP " + response.status);
    const payload = await response.json();
    if (channel === "web") return payload;
    if (payload.error || payload.result?.isError || !payload.result?.structuredContent)
      throw new Error("Journal tool failed");
    return payload.result.structuredContent;
  }

  await verifyJournalContract<Snapshot>({
    homepage: () => request(null, "/"),
    guestJournal: () => request(null, "/journal"),
    guestWebRead: () => request(null, readPath),
    guestChatRead: () => tool(null, "get_journal", { from: date, to: date }),
    read: async (channel, user) =>
      result(
        channel === "web"
          ? await request(user, readPath)
          : await tool(user, "get_journal", { from: date, to: date }),
        channel,
      ),
    records: (state) => state.days[date]?.notes?.map((note) => note.text) ?? [],
    async write(channel, user, snapshot, text) {
      const patch: Day = { notes: [{ id: "note-1", time: "", theme: "Check-in", text }] };
      const response =
        channel === "web"
          ? await request(user, "/api/journal", "PUT", {
              date,
              revision: snapshot.revision,
              journalId: snapshot.journalId,
              day: { ...snapshot.days[date], ...patch },
            })
          : await tool(user, "update_journal_day", {
              date,
              revision: snapshot.revision,
              journalId: snapshot.journalId,
              patch,
            });
      await result(response, channel);
    },
  });
});
