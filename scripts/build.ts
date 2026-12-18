import { homePage } from "./home-page.ts";
import { indexPage } from "./index-page.ts";
import { execFileSync } from "node:child_process";
import { cp, writeFile, mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWorker } from "./build-worker.ts";

const project = fileURLToPath(new URL("../", import.meta.url));
const output = join(project, "dist");
const build = await mkdtemp(join(project, ".build-"));
try {
  const compiler = join(
    dirname(fileURLToPath(import.meta.resolve("typescript/package.json"))),
    "bin",
    "tsc",
  );
  execFileSync(process.execPath, [compiler, "--outDir", build], { cwd: project, stdio: "inherit" });
  await cp(join(project, "public"), build, { recursive: true });
  await writeFile(join(build, "home.html"), homePage());
  await writeFile(join(build, "index.html"), indexPage());
  const serverBuild = join(build, ".worker");
  execFileSync(
    process.execPath,
    [compiler, "-p", "tsconfig.worker.json", "--outDir", serverBuild],
    { cwd: project, stdio: "inherit" },
  );
  await buildWorker(build, join(serverBuild, "src", "server", "site.js"));
  await rm(serverBuild, { recursive: true, force: true });
  await rm(output, { recursive: true, force: true });
  await rename(build, output);
} finally {
  await rm(build, { recursive: true, force: true });
}
