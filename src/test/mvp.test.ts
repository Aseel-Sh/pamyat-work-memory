import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CaptureEngine } from "../capture.js";
import { revision } from "../retrieval.js";
import { Vault } from "../vault.js";

const cli = fileURLToPath(new URL("../index.js", import.meta.url));
const notePath = "Gateway/Routing.md";
const original = "---\naliases: [Relay]\nowner: Fictional Team # keep this comment\n---\n# Routing\n\n## Decisions\n\nQueue fallback uses route labels.\n\n## Runbook\n\nCheck the rehearsal dashboard.\n";

async function fixture(t: TestContext, readOnly = false) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-mvp-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const vault = path.join(root, "Fictional Vault");
  await fs.mkdir(path.join(vault, "Gateway"), { recursive: true });
  await fs.mkdir(path.join(vault, "Relay"));
  await fs.writeFile(path.join(vault, notePath), original);
  await fs.writeFile(path.join(vault, "Relay/Fallback.md"), "# Relay fallback\n\nQueue fallback needs the amber lease.\n");
  const config = path.join(root, "memory.json");
  await fs.writeFile(config, JSON.stringify({
    vaultPath: vault, readOnly, excludeFolders: ["Private"], capture: { mode: "direct", maxAutoChars: 100 },
    projects: [
      { id: "gateway", name: "Fictional Gateway", aliases: ["FG"], folders: ["Gateway"], relationships: [{ type: "depends_on", target: "relay" }] },
      { id: "relay", name: "Fictional Relay", folders: ["Relay"] },
    ],
  }));
  async function connect() {
    const client = new Client({ name: "fictional-mvp-test", version: "1" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "serve", "--config", config, "--vault", vault] }));
    return client;
  }
  return { vault, connect };
}

function responseText(result: Record<string, unknown>): string {
  const blocks = result.content;
  assert.ok(Array.isArray(blocks));
  assert.equal(blocks[0]?.type, "text");
  return String(blocks[0].text);
}

test("engineering MCP exposes four tools and searches across configured dependencies selectively", async t => {
  const fixtureData = await fixture(t);
  const client = await fixtureData.connect();
  try {
    assert.deepEqual((await client.listTools()).tools.map(tool => tool.name).sort(), ["capture", "projects", "read", "search"]);
    assert.match(client.getInstructions() ?? "", /Before an unsolicited modification or deletion, ask the user unless this session already authorizes/);
    for (const [scope, shouldFindRelay] of [[{ project: "FG" }, false], [{ project: "FG", includeRelated: true }, true], [{}, true]] as const) {
      const result = JSON.parse(responseText(await client.callTool({ name: "search", arguments: { query: '"queue fallback"', ...scope, limit: 2 } })));
      const paths = result.results.map((hit: { relPath: string }) => hit.relPath);
      assert.ok(paths.includes(notePath));
      assert.equal(paths.includes("Relay/Fallback.md"), shouldFindRelay);
    }
  } finally { await client.close(); }
});

test("a new session reads the vault's original YAML and directly appends a verified correction without an approval", async t => {
  const fixtureData = await fixture(t);
  const client = await fixtureData.connect();
  try {
    const create = { title: "Lease rationale", content: "---\naliases: [Amber lease]\n---\n# Lease rationale\n\nDecision: preserve the expiration observation and the cost of longer waits during a fictional relay drill.",
      operation: "create", category: "architecture", target: { path: "Relay/Lease Rationale.md" }, evidence: "user_reported" };
    const result = JSON.parse(responseText(await client.callTool({ name: "capture", arguments: { request: create } })));
    assert.equal(result.status, "applied", JSON.stringify(result));
  } finally { await client.close(); }

  const fresh = await fixtureData.connect();
  try {
    const search = JSON.parse(responseText(await fresh.callTool({ name: "search", arguments: { query: '"lease rationale"' } })));
    assert.ok(search.results.some((hit: { relPath: string }) => hit.relPath === "Relay/Lease Rationale.md"));
    const read = responseText(await fresh.callTool({ name: "read", arguments: { ids: [notePath] } }));
    assert.ok(read.endsWith(original));
    const currentRevision = read.match(/revision: ([a-f0-9]{64})/)?.[1];
    assert.ok(currentRevision);
    const fragment = "Correction: the current queue fallback no longer requires route labels after the fictional routing change. Retain the original decision as history.";
    const append = { title: "Queue fallback correction", content: fragment, category: "architecture", operation: "append_section",
      target: { path: notePath, revision: currentRevision, headings: ["Routing", "Decisions"] }, evidence: "verified_finding", state: "verified",
      source: { type: "investigation", reference: "fictional commit 9876cba, src/routing.ts" }, verification: "The fictional fallback test passed without a route label." };
    const call = async () => JSON.parse(responseText(await fresh.callTool({ name: "capture", arguments: { request: append } })));
    const saved = await call();
    assert.equal(saved.status, "applied", JSON.stringify(saved));
    assert.equal((await call()).status, "duplicate");
    const updated = await fs.readFile(path.join(fixtureData.vault, notePath), "utf8");
    const followingHeading = original.indexOf("## Runbook");
    assert.ok(updated.startsWith(original.slice(0, followingHeading)));
    assert.ok(updated.endsWith(original.slice(followingHeading)));
    assert.ok(updated.indexOf(fragment) < updated.indexOf("## Runbook"));
    assert.ok(updated.includes(fragment));
    await assert.rejects(fs.stat(path.join(fixtureData.vault, ".pamyat/capture/approvals")), { code: "ENOENT" });
  } finally { await fresh.close(); }
});

test("engineering capture keeps read-only, path, target and operation boundaries", async t => {
  const locked = await fixture(t, true);
  const readOnlyClient = await locked.connect();
  try {
    assert.deepEqual((await readOnlyClient.listTools()).tools.map(tool => tool.name).sort(), ["projects", "read", "search"]);
    await assert.rejects(fs.stat(path.join(locked.vault, ".pamyat")), { code: "ENOENT" });
  } finally { await readOnlyClient.close(); }

  const fixtureData = await fixture(t);
  const client = await fixtureData.connect();
  try {
    const create = { title: "Probe checklist", content: "# Probe checklist\n\nCheck the power switch.", operation: "create", category: "workflow" };
    for (const request of [
      { ...create, target: { path: "../Outside.md" } },
      { ...create, target: { path: "Private/Blocked.md" } },
      { ...create, target: { path: notePath }, operation: "delete_note" },
      { ...create, target: { path: "Review.md" }, category: "professional" },
    ]) {
      assert.equal((await client.callTool({ name: "capture", arguments: { request } })).isError, true);
    }
    const occupied = await client.callTool({ name: "capture", arguments: { request: { ...create, target: { path: notePath } } } });
    assert.equal(JSON.parse(responseText(occupied)).status, "needs_target");
    const stale = await client.callTool({ name: "capture", arguments: { request: {
      ...create, operation: "append_section", target: { path: notePath, revision: "0".repeat(64) },
    } } });
    assert.equal(JSON.parse(responseText(stale)).status, "stale_revision");
    assert.equal(await fs.readFile(path.join(fixtureData.vault, notePath), "utf8"), original);
    await assert.rejects(fs.stat(path.join(fixtureData.vault, "Private")), { code: "ENOENT" });
  } finally { await client.close(); }
});

test("direct append preserves an external edit detected after the write was staged", async t => {
  const fixtureData = await fixture(t);
  const vault = await Vault.open(fixtureData.vault, { workMode: true, readOnly: false, capture: { mode: "direct" } });
  const existing = await vault.load(notePath);
  assert.ok(existing);
  const externalEdit = original + "\nExternal operator update.\n";
  const engine = new CaptureEngine(vault, { async phase(phase) {
    if (phase === "before_replace") await fs.writeFile(path.join(fixtureData.vault, notePath), externalEdit);
  } });
  const result = await engine.capture({ title: "Fictional probe", content: "The copper switch was inspected after the drill.", category: "workflow",
    format: "vault_native", operation: "append_section", target: { path: notePath, revision: revision(existing) } });
  assert.equal(result.status, "stale_revision", JSON.stringify(result));
  assert.equal(await fs.readFile(path.join(fixtureData.vault, notePath), "utf8"), externalEdit);
});

test("direct MCP replaces a section and removes exact lines from its native capture", async t => {
  const fixtureData = await fixture(t);
  const client = await fixtureData.connect();
  try {
    const call = async (request: object) => JSON.parse(responseText(await client.callTool({ name: "capture", arguments: { request } })));
    const currentRevision = async () => responseText(await client.callTool({ name: "read", arguments: { ids: [notePath] } }))
      .match(/revision: ([a-f0-9]{64})/)?.[1];
    const obsolete = "A mauve override is used during fallback.";
    const retained = "Fallback now requires an amber lease.";
    const replaced = await call({ title: "Routing contract", content: `${retained}\n\n${obsolete}`, category: "architecture",
      operation: "replace_section", target: { path: notePath, revision: await currentRevision(), headings: ["Routing", "Decisions"] } });
    assert.equal(replaced.status, "applied", JSON.stringify(replaced));
    const before = await fs.readFile(path.join(fixtureData.vault, notePath), "utf8");
    assert.doesNotMatch(before, /uses route labels/);
    assert.ok(before.includes("<!-- pamyat:capture:"));
    const request = { title: "Retire the obsolete override", content: "", category: "architecture", operation: "replace_text",
      target: { path: notePath, revision: await currentRevision(), text: obsolete } };
    const removed = await call(request);
    assert.equal(removed.status, "applied", JSON.stringify(removed));
    assert.equal((await call(request)).status, "duplicate");
    const updated = await fs.readFile(path.join(fixtureData.vault, notePath), "utf8");
    assert.ok(updated.startsWith(original.slice(0, original.indexOf("Queue fallback"))));
    assert.ok(updated.endsWith(original.slice(original.indexOf("## Runbook"))));
    assert.ok(updated.includes(retained));
    assert.ok(!updated.includes(obsolete));
    assert.ok(!updated.includes("<!-- pamyat:capture:"));
    const search = JSON.parse(responseText(await client.callTool({ name: "search", arguments: { query: '"mauve override"' } })));
    assert.deepEqual(search.results, []);
  } finally { await client.close(); }
});

test("exact edit preserves CRLF and frontmatter, rejects ambiguity, and checks the supporting revision", async t => {
  const fixtureData = await fixture(t);
  const vault = await Vault.open(fixtureData.vault, { workMode: true, readOnly: false, capture: { mode: "direct" } });
  const engine = new CaptureEngine(vault);
  const relative = "Relay/Field notes.md";
  const yaml = "---\r\nowner: Fictional Unit\r\n---\r\n";
  const before = yaml + "Check the sensor.\r\n\r\nCheck the sensor.\r\nA spare latch is optional.\r\n";
  const absolute = path.join(fixtureData.vault, relative);
  await fs.writeFile(absolute, before);
  const target = await vault.load(relative);
  assert.ok(target);
  const request = { title: "Field correction", format: "vault_native", content: "A spare latch is required.", category: "workflow",
    operation: "replace_text", target: { path: relative, revision: revision(target), text: "A spare latch is optional." } };
  await fs.writeFile(path.join(fixtureData.vault, "Relay/Reference.md"), `# Reference\n\n${request.content}\n`);
  const ambiguous = await engine.capture({ ...request, target: { ...request.target, text: "Check the sensor." } });
  assert.equal(ambiguous.status, "rejected");
  assert.match(ambiguous.message, /ambiguous/);
  const yamlEdit = await engine.capture({ ...request, target: { ...request.target, text: "owner: Fictional Unit" } });
  assert.equal(yamlEdit.status, "rejected");
  assert.equal((await engine.capture({ ...request, target: { ...request.target, revision: "0".repeat(64) } })).status, "stale_revision");
  assert.equal((await engine.capture({ ...request, source: { type: "technical_documentation", note: { path: notePath, revision: "0".repeat(64) } } })).status, "stale_revision");
  assert.equal(await fs.readFile(absolute, "utf8"), before);
  const updated = await engine.capture(request);
  assert.equal(updated.status, "applied", JSON.stringify(updated));
  assert.equal(await fs.readFile(absolute, "utf8"), before.replace("A spare latch is optional.", request.content));
});

test("recovery finishes a published deletion without restoring obsolete text and retains the before-image", async t => {
  const fixtureData = await fixture(t);
  const vault = await Vault.open(fixtureData.vault, { workMode: true, readOnly: false, capture: { mode: "direct" } });
  const target = await vault.load(notePath);
  assert.ok(target);
  const engine = new CaptureEngine(vault, { async phase(phase) {
    if (phase === "saved") throw new Error("Synthetic interruption after publication");
  } });
  const request = { title: "Retire old fallback", content: "", category: "architecture", format: "vault_native", operation: "replace_text",
    target: { path: notePath, revision: revision(target), text: "Queue fallback uses route labels." } };
  const interrupted = await engine.capture(request);
  assert.equal(interrupted.status, "partially_completed", JSON.stringify(interrupted));
  assert.equal(interrupted.noteWritten, true);
  const restarted = new CaptureEngine(vault);
  assert.equal((await restarted.recover()).status, "recovered");
  assert.equal((await restarted.history(String(interrupted.id))).before, original);
  assert.equal((await restarted.capture(request)).status, "duplicate");
  assert.equal(await fs.readFile(path.join(fixtureData.vault, notePath), "utf8"), original.replace("Queue fallback uses route labels.\n", ""));
});
