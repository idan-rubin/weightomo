import { readdir, mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, posix } from "node:path";
import type { SiteAssets } from "../server/worker.ts";

const contentTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".svg", "image/svg+xml"],
]);

export async function collectAssets(outDir: string): Promise<SiteAssets> {
  const assets: SiteAssets = {};
  async function collect(relativeDir: string): Promise<void> {
    const entries = await readdir(join(outDir, relativeDir), { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      if (entry.name.startsWith(".") || entry.name === "server") continue;
      const relative = posix.join(relativeDir, entry.name);
      if (entry.isDirectory()) {
        await collect(relative);
      } else if (entry.isFile()) {
        const type = contentTypes.get(extname(entry.name));
        if (type) assets["/" + relative] = [type, await readFile(join(outDir, relative), "utf8")];
      }
    }
  }
  await collect("");
  if (!assets["/index.html"]) throw new Error("Build the browser assets before the Sites Worker.");
  return assets;
}

/** Package the browser build and session endpoint as a single Sites Worker. */
export async function buildWorker(outDir: string, compiledWorker: string): Promise<void> {
  const assets = await collectAssets(outDir);
  const source = await readFile(compiledWorker, "utf8");
  const module = source + "\nexport default createSiteWorker(" + JSON.stringify(assets) + ");\n";
  const dir = join(outDir, "server");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.js"), module);
}
