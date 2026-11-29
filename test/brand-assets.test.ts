import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { collectAssets } from "../scripts/build-worker.ts";
import { createSiteWorker } from "../src/server/worker.ts";

test("the preview and published Worker serve the wordmark with the SVG media type", async () => {
  const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
  const worker = createSiteWorker(await collectAssets(publicDir));
  const response = await worker.fetch(new Request("http://localhost/wordmark.svg"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "image/svg+xml");
  assert.match(await response.text(), /<svg\b/);
});
