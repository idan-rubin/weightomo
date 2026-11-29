import assert from "node:assert/strict";
import { test } from "node:test";
import { accountActionPath, readAccount } from "../src/web/account.ts";
import { createSiteWorker } from "../src/server/worker.ts";

const worker = createSiteWorker({
  "/home.html": ["text/html; charset=utf-8", "<main>Home</main>"],
  "/index.html": ["text/html; charset=utf-8", "<main>Weight</main>"],
});
const origin = "https://weight.example.chatgpt.site";
const profileUrl = origin + "/api/account";

test("returning visitors open their journal without a second sign-in", async () => {
  const headers = {
    "oai-authenticated-user-id": "returning-visitor",
    "oai-authenticated-user-email": "visitor@example.invalid",
  };
  for (const path of ["/", "/index.html", "/home.html"]) {
    for (const method of ["GET", "HEAD"]) {
      const home = await worker.fetch(new Request(origin + path, { method, headers }));
      assert.equal(home.status, 302);
      assert.equal(home.headers.get("Location"), "/journal");
      assert.equal(home.headers.get("Cache-Control"), "private, no-store");
      const guest = await worker.fetch(new Request(origin + path, { method }));
      assert.equal(guest.status, 200);
      assert.equal(guest.headers.get("Location"), null);
    }
  }
  const journal = await worker.fetch(new Request(origin + "/journal", { headers }));
  assert.equal(journal.status, 200);
  assert.equal(await journal.text(), "<main>Weight</main>");
});

test("provider links navigate back to the current journal view using a same-origin path", () => {
  assert.equal(
    accountActionPath(false, "#week"),
    "/signin-with-chatgpt?return_to=%2Fjournal%23week",
  );
  assert.equal(accountActionPath(true, "#monthly-stats"), "/signout-with-chatgpt?return_to=%2F");
  assert.equal(
    accountActionPath(false, "//example.com"),
    "/signin-with-chatgpt?return_to=%2Fjournal",
  );
});

test("Sites profiles are specific to each request and cannot be cached", async () => {
  const res = await worker.fetch(
    new Request(profileUrl, {
      headers: {
        "oai-authenticated-user-id": "person-a",
        "oai-authenticated-user-email": "one@example.invalid",
        "oai-authenticated-user-full-name": encodeURIComponent("שם לדוגמה"),
        "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
      },
    }),
  );
  assert.deepEqual(await res.json(), {
    state: "signed-in",
    id: "person-a",
    displayName: "שם לדוגמה",
  });
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  const guest = await worker.fetch(new Request(profileUrl));
  assert.deepEqual(await guest.json(), { state: "signed-out" });
  const different = await worker.fetch(
    new Request(profileUrl, {
      headers: {
        "oai-authenticated-user-id": "person-b",
        "oai-authenticated-user-email": "two@example.invalid",
        "oai-authenticated-user-full-name": "%zz",
        "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
      },
    }),
  );
  assert.deepEqual(await different.json(), {
    state: "signed-in",
    id: "person-b",
    displayName: "two@example.invalid",
  });
});

test("incomplete identities and non-Sites hosts cannot assert authenticated sessions", async () => {
  const headers = { "oai-authenticated-user-id": "demo" };
  assert.deepEqual(await (await worker.fetch(new Request(profileUrl, { headers }))).json(), {
    state: "signed-out",
  });
  const local = await worker.fetch(
    new Request("http://localhost/api/account", {
      headers: {
        ...headers,
        "oai-authenticated-user-email": "demo@example.invalid",
      },
    }),
  );
  assert.deepEqual(await local.json(), { state: "unavailable" });
});

test("the worker leaves provider routes to Dispatch and serves only its own read-only endpoints", async () => {
  assert.equal((await worker.fetch(new Request(origin + "/signin-with-chatgpt"))).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/signout-with-chatgpt"))).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/__proto__"))).status, 404);
  assert.equal((await worker.fetch(new Request(profileUrl, { method: "POST" }))).status, 405);
  assert.equal(await (await worker.fetch(new Request(profileUrl, { method: "HEAD" }))).text(), "");
  assert.equal(await (await worker.fetch(new Request(origin))).text(), "<main>Home</main>");
});

test("the account adapter distinguishes a real logged-out session from static and failed requests", async () => {
  const session = await readAccount(async (path, opts) => {
    assert.equal(path, "/api/account");
    assert.equal(opts?.credentials, "same-origin");
    assert.equal(opts?.cache, "no-store");
    return worker.fetch(new Request(profileUrl));
  });
  assert.deepEqual(session, { state: "signed-out" });
  assert.deepEqual(await readAccount(async () => new Response(null, { status: 404 })), {
    state: "unavailable",
  });
  assert.deepEqual(
    await readAccount(
      async () => new Response("<html>", { headers: { "Content-Type": "text/html" } }),
    ),
    { state: "unavailable" },
  );
  await assert.rejects(
    readAccount(async () => Response.json({ state: "signed-in", id: "", displayName: "" })),
  );
  await assert.rejects(readAccount(async () => new Response(null, { status: 500 })));
});
