import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createSiteWorker } from "../src/server/worker.ts";
import { collectAssets } from "./build-worker.ts";

const args = process.argv.slice(2);
const portArg = args.indexOf("--port");
const port = Number(portArg < 0 ? (process.env.PORT ?? 4173) : args[portArg + 1]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const worker = createSiteWorker(await collectAssets(dist));
const site = createServer(async (req, res) => {
  try {
    // The development server always creates an anonymous local request.
    // It never forwards browser-supplied host or identity headers to the worker.
    const path = new URL(req.url ?? "/", "http://localhost");
    const response = await worker.fetch(
      new Request("http://localhost" + path.pathname + path.search, { method: req.method }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  } catch {
    res.writeHead(400).end();
  }
});
site.listen(port, "0.0.0.0", () => console.log("weightomo is running at http://localhost:" + port));
