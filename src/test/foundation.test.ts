/** All data in these tests is fictional and generated in temporary directories. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Vault } from "../vault.js";
import { loadConfig } from "../config.js";
import { parsePage } from "../frontmatter.js";
import { search } from "../search.js";
import { renamePage } from "../links.js";
import { rebuildIndex } from "../index-file.js";

const cli = fileURLToPath(new URL("../index.js", import.meta.url));
const example = fileURLToPath(new URL("../../config/work.example.json", import.meta.url));
function textOf(result: Record<string, unknown>): string { return JSON.stringify(result.content); }

test("note frontmatter is data and cannot select executable parsers", () => {
  assert.throws(() => parsePage("---javascript\n({ title: 'Fictional executable data' })\n---\nBody", "unsafe"), /Unsupported frontmatter language/);
  assert.throws(() => parsePage("\uFEFF---js\n({})\n---\nBody", "unsafe"), /Unsupported frontmatter language/);
  assert.equal(parsePage('---json\n{"title":"Fictional JSON"}\n---\nBody', "json-note").frontmatter.title, "Fictional JSON");
  assert.equal(parsePage("---yaml\ntitle: Fictional YAML\n---\nBody", "yaml-note").frontmatter.title, "Fictional YAML");
});

test("config validates project vocabulary, paths, defaults and directed relationships", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-config-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const filename = path.join(root, "work.json");
  const load = async (data: object) => { await fs.writeFile(filename, JSON.stringify(data)); return loadConfig(filename); };
  const config = await load({ vaultPath: "fictional-vault" });
  assert.equal(config.vaultPath, path.join(root, "fictional-vault"));
  assert.equal(config.readOnly, true);
  assert.equal(config.indexPath, ".pamyat/index.md");
  for (const data of [
    { vaultPath: "x", folders: { entity: "../escape" } },
    { vaultPath: "x", folders: { entity: "C:\\escape" } },
    { vaultPath: "x", folders: { typo: "Notes" } },
    { vaultPath: "x", readOnly: "false" },
    { vaultPath: "x", indexPath: "same.md", logPath: "same.md" },
    { vaultPath: "x", telemetry: true },
    { vaultPath: "x", projects: [{ id: "a", name: "Alpha", aliases: ["B"] }, { id: "b", name: "Beta" }] },
    { vaultPath: "x", projects: [{ id: "a", name: "Alpha", relationships: [{ type: "depends_on", target: "missing" }] }] },
  ]) await assert.rejects(() => load(data));
  assert.equal((await loadConfig(example)).projects?.length, 2);
});

test("existing folders, loose frontmatter, project synonyms, conflicts and safe rename", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-layout-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const config = await loadConfig(example);
  // Exercise retained low-level legacy storage behavior; configured writes are
  // now separately covered by the proposal-policy regression suite.
  const vault = await Vault.open(root, { ...config, readOnly: false, workMode: false });
  await fs.mkdir(path.join(root, "Existing/Team"), { recursive: true });
  const original = "---\nowner: Fictional Unit\naliases: [Beacon]\n---\n# Aurora Lantern\nFictional launch decision.";
  await fs.writeFile(path.join(root, "Existing/Team/Decision.md"), original);
  await fs.writeFile(path.join(root, "index.md"), "User index");
  await fs.writeFile(path.join(root, "log.md"), "User log");
  await fs.mkdir(path.join(root, "Personal"));
  await fs.writeFile(path.join(root, "Personal/secret.md"), "ALN excluded fictional note");
  const before = await vault.load("Decision");
  assert.equal(before?.frontmatter.owner, "Fictional Unit");
  for (const query of ["ALN", "Aurora Lantern", "Lantern Renewal"]) {
    assert.deepEqual((await search(vault, { query })).map((p) => p.id), ["Decision"]);
  }
  assert.equal((await search(vault, { project: "aln", query: "launch" })).length, 1);
  assert.equal((await search(vault, { project: "cedar" })).length, 0);
  await assert.rejects(() => search(vault, { project: "unknown" }), /Unknown project/);
  await vault.writePage({ frontmatter: before!.frontmatter, body: before!.body + "\nReviewed." });
  assert.equal((await vault.load("Decision"))?.relPath, "Existing/Team/Decision.md");
  assert.equal((await vault.load("Decision"))?.frontmatter.owner, "Fictional Unit");
  await assert.rejects(() => vault.writePage({ frontmatter: before!.frontmatter, body: "stale", expectedMtimeMs: 1 }), /Conflict/);
  const fm = parsePage("# Cedar Harbor", "cedar-note").frontmatter;
  await vault.writePage({ frontmatter: { ...fm, type: "entity" }, body: "Fictional CDH. See [[Decision]]." });
  assert.equal((await vault.load("cedar-note"))?.relPath, "Work/Projects/cedar-note.md");
  const moved = await renamePage(vault, "Decision", "decision-renamed");
  assert.equal(moved.movedTo, "Existing/Team/decision-renamed.md");
  assert.match((await vault.load("cedar-note"))!.body, /\[\[decision-renamed\]\]/);
  await rebuildIndex(vault);
  await vault.appendLog("Fictional verification");
  assert.match(await fs.readFile(path.join(root, ".pamyat/index.md"), "utf8"), /decision-renamed/);
  assert.equal(await fs.readFile(path.join(root, "index.md"), "utf8"), "User index");
  assert.equal(await fs.readFile(path.join(root, "log.md"), "utf8"), "User log");
});

test("read-only blocks every Vault mutation; duplicate basenames require explicit reads", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-duplicates-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const dir of ["A", "B"]) {
    await fs.mkdir(path.join(root, dir));
    await fs.writeFile(path.join(root, dir, "Status.md"), `# Fictional ${dir}`);
  }
  const vault = await Vault.open(root, { readOnly: true });
  await assert.rejects(() => vault.load("Status"), /Ambiguous/);
  assert.match((await vault.load("B/Status.md"))!.body, /Fictional B/);
  const fm = parsePage("", "new-page").frontmatter;
  for (const mutation of [
    () => vault.writePage({ frontmatter: fm, body: "test" }),
    () => vault.deletePage("Status"), () => vault.appendLog("test"),
    () => vault.writeRawFile("index.md", "test"), () => renamePage(vault, "Status", "new"),
  ]) await assert.rejects(mutation, /read-only/);
  const writable = await Vault.open(root);
  await fs.writeFile(path.join(root, "Unique.md"), "Fictional unique");
  await assert.rejects(() => renamePage(writable, "Unique", "new"), /unique filenames/);
  assert.ok(await writable.load("Unique"));
});

test("path traversal, reserved files and symlink/junction escapes are rejected", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-path-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const inside = path.join(root, "vault");
  const outside = path.join(root, "outside");
  await fs.mkdir(inside); await fs.mkdir(outside);
  await fs.writeFile(path.join(outside, "secret.md"), "Fictional outside");
  const vault = await Vault.open(inside);
  await assert.rejects(() => vault.readRawFile("../outside/secret.md"), /outside the vault/);
  await assert.rejects(() => vault.writeRawFile("../outside/new.md", "test"), /outside the vault/);
  const fm = parsePage("", "index").frontmatter;
  await assert.rejects(() => vault.writePage({ frontmatter: fm, body: "test", relPath: "index.md" }), /reserved/);
  await assert.rejects(() => vault.writePage({ frontmatter: { ...fm, id: "../escape" }, body: "test" }), /filename/);
  // Windows junctions do not need developer mode or administrator privileges.
  await fs.symlink(outside, path.join(inside, "escape"), process.platform === "win32" ? "junction" : "dir");
  assert.deepEqual(await vault.listPageRefs(), []);
  await assert.rejects(() => vault.readRawFile("escape/secret.md"), /symbolic link or junction/);
  await assert.rejects(() => vault.writeRawFile("escape/new.md", "test"), /symbolic link or junction/);
  const logVault = await Vault.open(inside, { logPath: "escape/log.md" });
  await assert.rejects(() => logVault.appendLog("test"), /symbolic link or junction/);
  assert.equal(await fs.readFile(path.join(outside, "secret.md"), "utf8"), "Fictional outside");
});

test("real stdio MCP handshake, project tools, read-only errors and configured write workflow", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-stdio-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const vaultPath = path.join(root, "Fictional Vault");
  await fs.mkdir(vaultPath);
  await fs.writeFile(path.join(vaultPath, "Beacon.md"), "# Aurora Lantern\nFictional launch plan.");
  const filename = path.join(root, "work.local.json");
  const config = JSON.parse(await fs.readFile(example, "utf8"));
  for (const readOnly of [true, false]) {
    await fs.writeFile(filename, JSON.stringify({ ...config, vaultPath, readOnly }));
    const client = new Client({ name: "fictional-smoke", version: "1.0.0" });
    try {
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "serve", "--config", filename], cwd: os.tmpdir() }));
      const names = (await client.listTools()).tools.map((tool) => tool.name).sort();
      assert.deepEqual(names, ["apply", "capture", "contributions", "link", "lint", "professional", "projects", "read", "review", "search"]);
      assert.match(client.getInstructions()!, /existing Obsidian vault/);
      assert.doesNotMatch(client.getInstructions()!, /Read core\/schema.md before/);
      const project = await client.callTool({ name: "projects", arguments: { name: "aln" } });
      assert.match(textOf(project), /depends_on/); assert.match(textOf(project), /cedar/);
      assert.match(textOf(await client.callTool({ name: "search", arguments: { query: "ALN" } })), /Beacon.md/);
      assert.match(textOf(await client.callTool({ name: "read", arguments: { ids: ["Beacon"] } })), /Fictional launch/);
      const write = await client.callTool({ name: "write", arguments: { title: "Fictional Cedar", type: "entity", body: "Fictional CDH launch." } });
      assert.equal(write.isError, true); // configured legacy tools cannot bypass review
      for (const call of [
        { name: "log", arguments: { op: "test", detail: "Fictional verification" } },
        { name: "link", arguments: { action: "rename", id: "Beacon", to: "beacon-renamed" } },
      ]) assert.equal((await client.callTool(call)).isError, true);
      assert.match(textOf(await client.callTool({ name: "lint", arguments: {} })), /Scanned/);
      assert.deepEqual(await fs.readdir(vaultPath), ["Beacon.md"]);
    } finally { await client.close(); }
  }
  const missingFlag = spawnSync(process.execPath, [cli, "serve", "--config"], { encoding: "utf8" });
  assert.equal(missingFlag.status, 1); assert.match(missingFlag.stderr, /requires a value/);
});
