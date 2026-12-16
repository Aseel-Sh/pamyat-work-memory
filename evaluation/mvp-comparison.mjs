// Component comparison. Run each arm in a fresh Node process after npm run build.
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { createFixture, projects } from "../dist/evaluation/fixture.js";
import { Vault } from "../dist/vault.js";
import { retrieve } from "../dist/retrieval.js";

const [arm, sizeArg] = process.argv.slice(2);
const size = Number(sizeArg);
if (!["direct", "pamyat"].includes(arm) || ![20, 100, 1000].includes(size))
  throw new Error("Use direct or pamyat and a fixture size of 20, 100 or 1000.");
const cases = [
  ["technical", "dead letter queue", ["Cedar/Technical.md"]],
  ["history", "audit ledger", ["Aurora/Meetings/2026-09-10.md"]],
  ["architecture", "retry policy", ["Aurora/Architecture.md", "Cedar/Architecture.md"]],
  ["conflict", "queue audit events", ["Cedar/Meetings/retention.md", "Cedar/Meetings/security.md"]],
  ["maintenance evidence", "gateway canary rollout", ["Aurora/Status.md"]],
  ["routine", "", []],
];
const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-compare-"));
const budget = 6500;
try {
  await createFixture(root, size);
  const vault = await Vault.open(root, {projects, readOnly:true, excludeFolders:["Personal"], retrieval:{maxContextChars:budget}});
  // Both arms get the same literal anchors. The direct arm returns matching lines
  // and one following line, including path and line number, up to the same budget.
  async function direct(phrase) {
    const hits = [];
    async function walk(dir) {
      for (const file of await fs.readdir(dir, {withFileTypes:true})) {
        if (file.name === "Personal" || file.name.startsWith(".")) continue;
        const abs = path.join(dir,file.name);
        if (file.isDirectory()) { await walk(abs); continue; }
        if (!file.isFile() || !file.name.endsWith(".md")) continue;
        const lines = (await fs.readFile(abs,"utf8")).split(/\r?\n/);
        const rel = path.relative(root,abs).split(path.sep).join("/");
        for (const [i,line] of lines.entries()) if (line.toLowerCase().includes(phrase)) {
          const hit = {path:rel, line:i+1, excerpt:lines.slice(i,i+2).join("\n")};
          if (JSON.stringify([...hits,hit]).length <= budget) hits.push(hit);
        }
      }
    }
    await walk(root);
    return {paths:hits.map(h => h.path), chars:JSON.stringify(hits).length};
  }
  for (const [task, phrase, expected] of cases) {
    const started = performance.now(), cpu = process.cpuUsage();
    let paths = [], chars = 0;
    if (phrase && arm === "direct") ({paths, chars} = await direct(phrase));
    if (phrase && arm === "pamyat") {
      const result = await retrieve(vault, {query:'"' + phrase + '"'});
      paths = result.results.map(hit => hit.relPath);
      chars = JSON.stringify(result).length;
    }
    const ms = performance.now() - started, usage = process.cpuUsage(cpu);
    const found = expected.filter(p => paths.includes(p)).length;
    console.log(JSON.stringify({arm,size,task,found,expected:expected.length,returned:new Set(paths).size,
      chars, calls:phrase ? 1 : 0, ms:+ms.toFixed(1), cpuMs:(usage.user+usage.system)/1000,
      peakMiB:+(process.resourceUsage().maxRSS/1024).toFixed(1)}));
  }
} finally { await fs.rm(root,{recursive:true,force:true}); }
