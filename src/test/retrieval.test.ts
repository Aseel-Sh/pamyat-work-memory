/** Fictional retrieval integration and regression tests. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Vault } from "../vault.js";
import { loadConfig } from "../config.js";
import { retrieve, expandPassage, serializeRetrieval } from "../retrieval.js";
import { sections } from "../passages.js";
import { parsePage } from "../frontmatter.js";
import { searchPages as baseline } from "../evaluation/baseline.js";
import { createFixture, evaluation, projects, quality, notes } from "../evaluation/fixture.js";

async function fixture(t: { after(fn: () => Promise<unknown>): void }, count?: number) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-retrieval-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await createFixture(root, count);
  const vault = await Vault.open(root, { readOnly: true, excludeFolders: ["Personal"], projects });
  return { root, vault };
}

test("fixed relevance judgments improve over the frozen iteration-1 ranker", async (t) => {
  const { vault } = await fixture(t, 100);
  const pages = await vault.loadAll();
  const before = evaluation.map((q) => baseline(pages, { ...q, limit: 5 }, projects).map((p) => p.relPath));
  const after: string[][] = [];
  for (const question of evaluation) {
    const response = await retrieve(vault, { ...question, limit: 5 });
    const sources = response.results.map((p) => p.relPath);
    after.push(sources);
    for (const source of question.expected) assert.ok(sources.includes(source), `${question.query}: missing ${source}`);
    if (!question.expected.length) assert.equal(sources.length, 0, question.query);
  }
  const oldQuality = quality(before), newQuality = quality(after);
  assert.ok(newQuality.recallAt5 > oldQuality.recallAt5);
  assert.equal(newQuality.recallAt5, 1);
  assert.equal(newQuality.mrrAt5, 1);
  assert.equal(newQuality.insufficientEvidenceAccuracy, 1);
});

test("phrases, identifier components and case-insensitive terms remain literal", async (t) => {
  const { vault } = await fixture(t);
  for (const query of ['"DEAD LETTER QUEUE"', "RefreshAccessToken", "refresh_access_token", "refresh-access-token", "leaseTimeout", "ConnectionPool.ts", "parseHTTPResponse"]) {
    const r = await retrieve(vault, { query });
    assert.equal(r.status, "ok", query);
    assert.ok(r.results.every((h) => h.relPath.startsWith("Cedar/") || h.relPath === "Knowledge/Identifiers.md"));
  }
  assert.equal((await retrieve(vault, { query: '"queue dead letter"' })).status, "insufficient_evidence");
  await assert.rejects(() => retrieve(vault, { query: '"unclosed' }), /Unclosed/);
  assert.equal((await retrieve(vault, { query: "the and how" })).results.length, 0);
});

test("project scope, explicit unions, ambiguity and bounded outgoing expansion", async (t) => {
  const { vault } = await fixture(t);
  assert.equal((await retrieve(vault, { query: "message routing", project: "ALN" })).results.length, 0);
  const related = await retrieve(vault, { query: "message routing", project: "ALN", includeRelated: true, diagnostics: true });
  assert.deepEqual(related.projects.relationships, [{ from: "aurora", type: "depends_on", target: "cedar", depth: 1 }]);
  assert.ok(related.results.some((p) => p.passages.some((s) => s.projectMatches.some((m) => m.id === "cedar" && m.match === "related"))));
  assert.equal((await retrieve(vault, { query: "histogram buckets", project: "ALN", includeRelated: true })).results.length, 0);
  vault.options.retrieval = { maxRelatedDepth: 2 };
  const deep = await retrieve(vault, { query: "histogram buckets", project: "ALN", includeRelated: true, relatedDepth: 2 });
  assert.ok(deep.results.some((p) => p.relPath === "Quartz/Overview.md"));
  assert.equal(deep.projects.relationships[1].depth, 2);
  const union = await retrieve(vault, { query: "ALN CDH retry policy", projects: ["ALN", "CDH"] });
  assert.ok(union.results.some((p) => p.relPath === "Aurora/Architecture.md"));
  assert.ok(union.results.some((p) => p.relPath === "Cedar/Architecture.md"));
  assert.equal((await retrieve(vault, { query: "ALN CDH retry policy" })).status, "ambiguous_project");
  await assert.rejects(() => retrieve(vault, { query: "retry policy", project: "unknown" }), /Unknown project/);
  // Cycles are visited once and expansion remains explicitly capped.
  vault.options.projects = [...projects.slice(0, 2), { ...projects[2], relationships: [{ type: "uses", target: "aurora" }] }];
  vault.options.retrieval = { maxRelatedDepth: 3, maxRelatedProjects: 1 };
  const capped = await retrieve(vault, { project: "ALN", includeRelated: true, relatedDepth: 3 });
  assert.equal(capped.projects.related.length, 1); assert.equal(capped.projects.expansionTruncated, true);
});

test("nested sections cite exact original lines, expand safely and reject stale revisions", async (t) => {
  const { root, vault } = await fixture(t);
  const r = await retrieve(vault, { query: "ALN circuit breaker recovery threshold", diagnostics: true });
  const passage = r.results.find((p) => p.relPath === "Aurora/Long.md")!.passages[0];
  assert.deepEqual(passage.headings, ["Platform handbook", "Circuit breaker", "Recovery threshold"]);
  assert.match(passage.excerpt, /three successful probes/);
  assert.doesNotMatch(passage.excerpt, /lunch menus|office plants/);
  const original = notes[passage.path].split("\n").slice(passage.startLine - 1, passage.endLine).join("\n");
  assert.equal(passage.excerpt, original);
  const expanded = await expandPassage(vault, { ...passage, contextLines: 0, maxChars: 1000 });
  assert.equal(expanded.excerpt, passage.excerpt);
  await fs.appendFile(path.join(root, passage.path), "\nFictional revised handbook.");
  await assert.rejects(() => expandPassage(vault, passage), /Stale passage/);
  await assert.rejects(() => expandPassage(vault, { path: passage.path, startLine: 1, endLine: 2 }), /outside the note body/);
});

test("Markdown heading parsing respects fences, setext headings and list context", () => {
  const body = "Title\n=====\nIntro\n\n## Operations\n- Step one\n- Step two\n```md\n# Not a heading\n```\n### Recovery\nOrdinary prose.\n";
  const parsed = parsePage(body, "fictional");
  const parts = sections({ ...parsed, id: "fictional", relPath: "Fictional.md", absPath: "unused", mtimeMs: 0 });
  assert.equal(parts.length, 3);
  assert.deepEqual(parts[2].headings, ["Title", "Operations", "Recovery"]);
  assert.match(parts[1].text, /- Step one\n- Step two/);
  assert.match(parts[1].text, /# Not a heading/);
});

test("duplicate filenames retain exact paths; CRLF and frontmatter line offsets remain correct", async (t) => {
  const { root, vault } = await fixture(t);
  const duplicates = await retrieve(vault, { query: "status" });
  assert.ok(duplicates.results.some((p) => p.relPath === "Aurora/Status.md"));
  assert.ok(duplicates.results.some((p) => p.relPath === "Other/Status.md"));
  await assert.rejects(() => vault.load("Status"), /Ambiguous/);
  const raw = "\uFEFF---\r\ntitle: Fictional CRLF\r\n---\r\n\r\n# Boundary\r\n\r\n## Inspection\r\nConfirmed: offsettoken is correctly cited.\r\n";
  await fs.writeFile(path.join(root, "Offsets.md"), raw);
  const r = await retrieve(vault, { query: "offsettoken" });
  const p = r.results[0].passages[0];
  assert.equal(p.excerpt, raw.split(/\r?\n/).slice(p.startLine-1, p.endLine).join("\n"));
  assert.equal(p.evidence.find((e) => e.kind === "confirmed")!.line, 8);
});

test("mirrored and repeated excerpts do not consume the budget twice", async (t) => {
  const { root, vault } = await fixture(t);
  const prose = "Confirmed: deduptoken has a fictional explanation with a safely reproducible example.";
  await fs.writeFile(path.join(root, "DupA.md"), `# First\n${prose}\n## Second\n${prose}`);
  await fs.writeFile(path.join(root, "DupB.md"), `# Mirror\n${prose}`);
  const r = await retrieve(vault, { query: "deduptoken" });
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].passages.length, 1);
  assert.equal(r.budget.mirroredNotes, 1);
  assert.equal((await retrieve(vault, {query:"deduptoken", includeMirrors:true})).results.length, 2);
});

test("search, direct read and expansion do not reuse cached files replaced by junctions", async (t) => {
  const { root, vault } = await fixture(t);
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-junction-fiction-"));
  t.after(() => fs.rm(outside, { recursive: true, force: true }));
  await fs.writeFile(path.join(outside, "Fake.md"), "Fictional OUTSIDE_ONLY_SENTINEL");
  await vault.load("Knowledge/mTLS.md");
  await fs.rename(path.join(root, "Knowledge"), path.join(root, "HiddenOriginal"));
  // The directory link is skipped on rediscovery, never followed from cache.
  await fs.symlink(outside, path.join(root, "Knowledge"), process.platform === "win32" ? "junction" : "dir");
  vault.options.excludeFolders!.push("HiddenOriginal");
  assert.equal(await vault.load("Knowledge/Fake.md"), null);
  await assert.rejects(() => expandPassage(vault, { path: "Knowledge/Fake.md", startLine: 1, endLine: 1 }), /not found or excluded/);
  assert.doesNotMatch(serializeRetrieval(await retrieve(vault, { query: "OUTSIDE_ONLY_SENTINEL" })), /OUTSIDE_ONLY_SENTINEL/);
  await assert.rejects(() => vault.readRawFile("Knowledge/Fake.md"), /symbolic link or junction/);
});

test("evidence labels and dates have explicit sources, never synthesized dates or confidence", async (t) => {
  const { root, vault } = await fixture(t);
  for (const [query, kind] of [["ALN Bloom filter", "hypothesis"], ["ALN deployed health checks", "completed"], ["QZO clock skew", "assumption"], ["ALN failover rehearsal", "planned"], ["ALN disaster recovery drill", "unresolved"]]) {
    const r = await retrieve(vault, { query });
    assert.ok(r.results.some((p) => p.passages.some((s) => s.evidence.some((e) => e.kind === kind))), query);
  }
  const dated = await retrieve(vault, { query: "ALN audit ledger retention" });
  assert.ok(dated.results[0].passages.some((s) => s.dates.some((d) => d.value === "2026-09-10" && d.basis === "frontmatter.date")));
  const undated = await retrieve(vault, { query: "mutual TLS" });
  assert.ok(undated.results.every((p) => p.passages.every((s) => s.dates.length === 0)));
  assert.doesNotMatch(JSON.stringify(undated), /"confidence"/);
  await fs.writeFile(path.join(root, "Historical.md"), "---\nstatus: outdated\n---\n# Fictional historicaltoken\nPreviously documented evidence.");
  const historical = await retrieve(vault, { query: "historicaltoken" });
  assert.ok(historical.results[0].passages[0].evidence.some((e) => e.kind === "outdated" && e.basis === "frontmatter.status"));
});

test("explicit conflicts and superseded decisions return both sources or disclose budget omission", async (t) => {
  const { root, vault } = await fixture(t);
  const response = await retrieve(vault, { query: "CDH storage decision" });
  assert.deepEqual(new Set(response.results.map((p) => p.relPath)), new Set(["Cedar/Decisions/current.md", "Cedar/Decisions/old.md"]));
  assert.ok(response.results.find((p) => p.relPath.endsWith("old.md"))!.passages.some((s) => s.evidence.some((e) => e.kind === "superseded")));
  const constrained = await retrieve(vault, { query: "CDH storage decision", limit: 1 });
  assert.equal(constrained.results.length, 0); assert.equal(constrained.budget.conflictSourcesOmitted, true);
  assert.match(constrained.message, /conflict sources/);
  const explicit = await retrieve(vault, { query: "CDH queue audit retention" });
  assert.ok(explicit.results.some((p) => p.relPath.endsWith("security.md")));
  assert.ok(explicit.results.some((p) => p.relPath.endsWith("retention.md")));
  // Supersession alone is explicit provenance, even without a shared conflict key
  // and when the replacement note uses different terminology.
  await fs.writeFile(path.join(root, "Earlier.md"), "---\nsuperseded_by: Later.md\n---\n# Quorum policy\nSuperseded: quorumpolicy used two replicas.");
  await fs.writeFile(path.join(root, "Later.md"), "# Replacement rule\nDecision: Five voters now participate.");
  const supersession = await retrieve(vault, { query: "quorumpolicy" });
  assert.deepEqual(new Set(supersession.results.map((p) => p.relPath)), new Set(["Earlier.md", "Later.md"]));
});

test("context budgets include serialized metadata and diagnostics, with no overlapping note passages", async (t) => {
  const { vault } = await fixture(t);
  vault.options.retrieval = { maxResults: 4, maxPassagesPerNote: 2, maxExcerptChars: 300, maxContextChars: 4096 };
  for (const diagnostics of [true, false]) {
    const r = await retrieve(vault, { query: "ALN", diagnostics, maxContextChars: 2048, limit: 100 });
    const text = serializeRetrieval(r);
    assert.ok(text.length <= 2048);
    assert.equal(r.budget.returnedChars, text.length);
    assert.equal(r.budget.estimatedTokens, Math.ceil(text.length/4));
    assert.match(r.budget.tokenEstimate, /estimate only/);
    assert.ok(r.results.length <= 4);
    for (const hit of r.results) {
      assert.ok(hit.passages.length <= 2);
      for (const p of hit.passages) {
        assert.ok(p.excerpt.length <= 300); assert.equal(!!p.diagnostics, diagnostics);
        assert.ok(hit.passages.every((o) => o === p || o.endLine < p.startLine || o.startLine > p.endLine));
      }
    }
  }
});

test("cache invalidates edits, new notes, deletes, renames, exclusions and size limits", async (t) => {
  const { root, vault } = await fixture(t);
  const initial = await vault.load("Knowledge/mTLS.md");
  assert.equal(await vault.load("Knowledge/mTLS.md"), initial, "unchanged parsed object is reused");
  await fs.writeFile(path.join(root, "Knowledge/mTLS.md"), "# Unique fictional newtoken\nUpdated evidence.");
  assert.notEqual(await vault.load("Knowledge/mTLS.md"), initial);
  assert.equal((await retrieve(vault, { query: "client certificates" })).results.length, 0);
  await fs.rename(path.join(root, "Knowledge/mTLS.md"), path.join(root, "Knowledge/Renamed.md"));
  assert.deepEqual((await retrieve(vault, { query: "newtoken" })).results.map((p) => p.relPath), ["Knowledge/Renamed.md"]);
  await fs.writeFile(path.join(root, "Knowledge/New.md"), "# Fictional secondtoken\nNew evidence.");
  assert.ok((await retrieve(vault, { query: "secondtoken" })).results.length);
  await fs.unlink(path.join(root, "Knowledge/New.md"));
  assert.equal((await retrieve(vault, { query: "secondtoken" })).results.length, 0);
  vault.options.excludeFolders!.push("Knowledge");
  assert.equal((await retrieve(vault, { query: "newtoken" })).results.length, 0);
  assert.equal(await vault.load("Knowledge/Renamed.md"), null);
  vault.options.excludeFolders!.pop();
  vault.options.retrieval = { maxFileBytes: 1024, maxCacheBytes: 0 };
  const uncached = await vault.load("Knowledge/Renamed.md");
  assert.notEqual(await vault.load("Knowledge/Renamed.md"), uncached, "zero cache budget disables retention");
  await fs.writeFile(path.join(root, "Knowledge/Huge.md"), "oversizetoken ".repeat(1000));
  const limited = await retrieve(vault, { query: "oversizetoken" });
  assert.equal(limited.completeness.complete, false);
  assert.ok(limited.completeness.issues.some((i) => i.path === "Knowledge/Huge.md" && i.reason === "oversized"));
  assert.equal(limited.results.length, 0);
  await assert.rejects(() => vault.load("Knowledge/Huge.md"), /oversized/);
});

test("excluded, hidden and unrelated private paths cannot be read or expanded; read-only leaves files intact", async (t) => {
  const { root, vault } = await fixture(t);
  await fs.mkdir(path.join(root, ".aws"));
  await fs.writeFile(path.join(root, ".aws/credentials.md"), "Fictional PRIVATE_PATH_SENTINEL");
  await fs.writeFile(path.join(root, ".env.md"), "Fictional PRIVATE_PATH_SENTINEL");
  await fs.writeFile(path.join(root, "credentials.env"), "Fictional PRIVATE_PATH_SENTINEL");
  const before = await fs.readdir(root, { recursive: true });
  for (const id of ["Personal/Excluded.md", "../Outside.md", ".env", ".env.md", ".aws/credentials.md", "credentials.env", "C:/Windows/win.ini"]) {
    assert.equal(await vault.load(id), null);
    await assert.rejects(() => expandPassage(vault, { path: id, startLine: 1, endLine: 2 }), /not found or excluded/);
  }
  await assert.rejects(() => vault.readRawFile("Personal/Excluded.md"), /excluded/);
  assert.doesNotMatch(serializeRetrieval(await retrieve(vault, { query: "EXCLUDED_FICTIONAL_ONLY" })), /EXCLUDED_FICTIONAL_ONLY/);
  assert.doesNotMatch(serializeRetrieval(await retrieve(vault, { query: "PRIVATE_PATH_SENTINEL" })), /PRIVATE_PATH_SENTINEL/);
  await retrieve(vault, { query: "ALN retention" });
  assert.deepEqual(await fs.readdir(root, { recursive: true }), before);
  assert.equal(await fs.readFile(path.join(root, "Aurora/Architecture.md"), "utf8"), notes["Aurora/Architecture.md"]);
});

test("malformed documents yield sanitized, explicit incomplete-search diagnostics", async (t) => {
  const { root, vault } = await fixture(t);
  await fs.writeFile(path.join(root, "Bad.md"), "---\ncredential: [FICTIONAL_SECRET_SENTINEL\n---\n");
  const r = await retrieve(vault, { query: "ALN retention" });
  assert.equal(r.completeness.complete, false);
  assert.deepEqual(r.completeness.issues, [{ path: "Bad.md", reason: "malformed" }]);
  assert.match(r.message, /incomplete/);
  assert.doesNotMatch(JSON.stringify(r), /FICTIONAL_SECRET_SENTINEL/);
  await assert.rejects(() => vault.load("Bad.md"), /malformed/);
  await assert.rejects(() => vault.loadAll(), /Incomplete scan/);
  await fs.writeFile(path.join(root, "Bad.md"), "# Corrected fictional repairtoken");
  assert.equal((await retrieve(vault, { query: "repairtoken" })).completeness.complete, true);
});

test("retrieval configuration rejects invalid sizes and unknown options", async (t) => {
  const { root } = await fixture(t);
  const file = path.join(root, "config.local.json");
  for (const retrieval of [{ maxFileBytes: 0 }, { maxContextChars: 10000000 }, { embeddings: true }, { maxRelatedDepth: 9 }]) {
    await fs.writeFile(file, JSON.stringify({ vaultPath: root, retrieval }));
    await assert.rejects(() => loadConfig(file));
  }
});

test("real MCP subprocess supports passage expansion, uncertainty, safe reads and all legacy tools", async (t) => {
  const { root } = await fixture(t);
  const configPath = path.join(root, "work.local.json");
  await fs.writeFile(configPath, JSON.stringify({ vaultPath: root, readOnly: true, projects, excludeFolders: ["Personal"] }));
  const client = new Client({ name: "fictional-retrieval", version: "2.0" });
  const cli = fileURLToPath(new URL("../index.js", import.meta.url));
  const call = async (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
  const json = (r: Record<string, unknown>) => JSON.parse((r.content as { text: string }[])[0].text);
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "serve", "--config", configPath] }));
    assert.equal((await client.listTools()).tools.length, 10);
    const found = json(await call("search", { query: "ALN circuit breaker recovery threshold", diagnostics: true }));
    const p = found.results[0].passages[0];
    const expanded = json(await call("read", { passage: { path: p.path, startLine: p.startLine, endLine: p.endLine, revision: p.revision, contextLines: 0 } }));
    assert.match(expanded.excerpt, /three successful probes/);
    assert.equal(json(await call("search", { query: "ALN quantum flux capacitor" })).status, "insufficient_evidence");
    assert.equal(json(await call("search", { query: "ALN CDH" })).status, "ambiguous_project");
    assert.equal((await call("read", { passage: { path: "Personal/Excluded.md", startLine: 1, endLine: 1 } })).isError, true);
    const excluded = await call("read", { ids: ["Personal/Excluded.md"] });
    assert.doesNotMatch(JSON.stringify(excluded), /EXCLUDED_FICTIONAL_ONLY/);
    assert.equal((await call("write", { title: "Fictional", type: "concept", body: "test" })).isError, true);
    await fs.appendFile(path.join(root, p.path), "\nFictional out of band edit.");
    assert.equal((await call("read", { passage: { path: p.path, startLine: p.startLine, endLine: p.endLine, revision: p.revision } })).isError, true);
  } finally { await client.close(); }
});

test("stable bytes survive sync-style ctime changes; real edits retry and repeated changes stay visible", async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-sync-"));
  t.after(() => fs.rm(root, {recursive: true, force: true}));
  const target = path.join(root, "Relay.md");
  await fs.writeFile(target, "# Original");
  const vault = await Vault.open(root, {readOnly: true, retrieval: {maxCacheBytes: 0}});
  let mode: "metadata" | "once" | "always" | "denied" = "metadata";
  let attempts = 0;
  const open = fs.open.bind(fs);
  t.mock.method(fs, "open", async (...args: Parameters<typeof fs.open>) => {
    if (args[0] !== target) return open(...args);
    attempts++;
    if (mode === "denied") throw Object.assign(new Error(), {code: "EACCES"});
    const handle = await open(...args);
    const stat = handle.stat.bind(handle);
    // Inject a sync event between positioned reads and the final handle stat.
    t.mock.method(handle, "stat", async () => {
      if (mode === "once" && attempts === 1 || mode === "always") await fs.appendFile(target, "!");
      const observed = await stat();
      observed.ctimeMs += 1000;
      return observed;
    });
    return handle;
  });
  assert.equal((await vault.load("Relay.md"))?.body, "# Original");
  assert.equal(attempts, 1);
  attempts = 0; mode = "once";
  assert.equal((await vault.load("Relay.md"))?.body, "# Original!");
  assert.equal(attempts, 2);
  attempts = 0; mode = "always";
  const exhausted = await retrieve(vault, {query: "Original"});
  assert.equal(attempts, 3);
  assert.equal(exhausted.completeness.complete, false);
  assert.deepEqual(exhausted.completeness.issues, [{path: "Relay.md", reason: "changed"}]);
  mode = "denied";
  assert.equal((await vault.scanPages()).issues[0].reason, "permission");
});

test("ranked continuation discloses caps and incoming traversal retains the registered edge", async t => {
  const {vault} = await fixture(t);
  vault.options.retrieval = {maxResults: 1};
  const first = await retrieve(vault, {query: '"retry policy"', limit: 4});
  assert.deepEqual(first.budget.reduced, ["maxResults"]);
  assert.equal(first.budget.nextOffset, 1);
  const next = await retrieve(vault, {query: '"retry policy"', limit: 4, offset: first.budget.nextOffset});
  assert.notEqual(next.results[0].relPath, first.results[0].relPath);
  assert.equal(next.budget.nextOffset, undefined);
  const incoming = await retrieve(vault, {project: "CDH", includeRelated: true, includeConsumers: true, query: "signed requests"});
  assert.ok(incoming.projects.relationships.some(e => e.from === "aurora" && e.type === "depends_on" && e.target === "cedar"));
  assert.ok(incoming.results.some(hit => hit.relPath === "Aurora/Architecture.md"));
});
