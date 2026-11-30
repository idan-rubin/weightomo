import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { collectAssets } from "../scripts/build-worker.ts";
import { createSiteWorker } from "../src/server/worker.ts";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));

for (const name of ["wordmark", "favicon"]) {
  test(`the preview and published Worker serve the ${name} with the SVG media type`, async () => {
    const worker = createSiteWorker(await collectAssets(publicDir));
    const response = await worker.fetch(new Request(`http://localhost/${name}.svg`));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Content-Type"), "image/svg+xml");
    assert.match(await response.text(), /<svg\b/);
  });
}

test("the homepage and the journal link the favicon", async () => {
  const assets = await collectAssets(publicDir);
  for (const page of ["/home.html", "/index.html"]) {
    assert.match(assets[page]![1], /<link rel="icon" href="\/favicon\.svg"/);
  }
});
