/** Reproducible local-only benchmark. Cold = fresh engine, not a flushed OS cache. */
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { performance } from "node:perf_hooks";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Vault } from "../vault.js";
import { Vault as BaselineVault } from "./baseline-vault.js";
import { search as baseline } from "./baseline.js";
import { retrieve } from "../retrieval.js";
import { createFixture, projects, evaluation, quality } from "./fixture.js";

const [mode = "baseline", sizeArg] = process.argv.slice(2);
if (!["baseline", "retrieval"].includes(mode)) throw new Error("Mode must be baseline or retrieval.");
if (!sizeArg) {
  const reports = [100, 1000, 5000].map((size) => {
    const child = spawnSync(process.execPath, ["--expose-gc", fileURLToPath(import.meta.url), mode, String(size)], { encoding: "utf8", maxBuffer: 10_000_000 });
    if (child.status !== 0) throw new Error(child.stderr || child.stdout);
    return JSON.parse(child.stdout);
  });
  console.log(JSON.stringify({ mode, node: process.version, platform: process.platform, reports }, null, 2));
} else {
  const size = Number(sizeArg);
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-benchmark-"));
  try {
    await createFixture(root, size);
    global.gc?.();
    const before = process.memoryUsage();
    const vault = await Vault.open(root, { readOnly: true, excludeFolders: ["Personal"], projects });
    const baselineVault = await BaselineVault.open(root, { readOnly: true, excludeFolders: ["Personal"], projects });
    const run = async (q: typeof evaluation[number]) => mode === "baseline" ?
      (await baseline(baselineVault, { ...q, limit: 5 })).map((p) => p.relPath) :
      (await retrieve(vault, { ...q, limit: 5 })).results.map((p) => p.relPath);
    const start = performance.now();
    await run(evaluation[0]);
    const coldMs = performance.now() - start;
    const warmMs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const start = performance.now(); await run(evaluation[i]); warmMs.push(performance.now() - start);
    }
    const results: string[][] = [];
    const responseChars: number[] = [];
    const excerptChars: number[] = [];
    for (const q of evaluation) {
      if (mode === "baseline") results.push(await run(q));
      else {
        const response = await retrieve(vault, { ...q, limit: 5 });
        results.push(response.results.map((p) => p.relPath));
        responseChars.push(JSON.stringify(response).length);
        excerptChars.push(response.results.reduce((total, hit) => total + hit.passages.reduce((sum, p) => sum + p.excerpt.length, 0), 0));
      }
    }
    const after = process.memoryUsage();
    global.gc?.();
    const retained = process.memoryUsage();
    console.log(JSON.stringify({ notes: size, coldMs, warmMs, warmMedianMs: [...warmMs].sort((a,b) => a-b)[1],
      memoryMiB: { rssBefore: before.rss / 1048576, rssAfter: after.rss / 1048576,
        heapBefore: before.heapUsed / 1048576, heapAfter: after.heapUsed / 1048576,
        heapRetainedAfterGC: retained.heapUsed / 1048576, maxRSS: process.resourceUsage().maxRSS / 1024 },
      quality: quality(results), results, responseChars, excerptChars }));
  } finally { await fs.rm(root, { recursive: true, force: true }); }
}
