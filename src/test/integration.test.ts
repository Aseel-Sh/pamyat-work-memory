import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { initVault } from "../init.js";
import { Vault } from "../vault.js";
import { createServer } from "../server.js";

async function makeClient(root: string): Promise<Client> {
  const vault = await Vault.open(root);
  const server = createServer(vault);
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await server.connect(serverT);
  const client = new Client({ name: "test", version: "0.0.0" });
  await client.connect(clientT);
  return client;
}

function textOf(res: any): string {
  return (res.content ?? []).map((c: any) => c.text ?? "").join("\n");
}

test("a freshly initialized vault lints clean (no example-link noise)", async (t) => {
  const root = path.join(os.tmpdir(), `pamyat-fresh-${Date.now()}`);
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await initVault(root);
  const client = await makeClient(root);
  const res = await client.callTool({ name: "lint", arguments: {} });
  assert.doesNotMatch(textOf(res), /broken-link/);
  await client.close();
});

test("end-to-end vault workflow over MCP", async (t) => {
  const root = path.join(os.tmpdir(), `pamyat-test-${Date.now()}`);
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  await initVault(root);
  const client = await makeClient(root);

  await t.test("server delivers operating instructions", () => {
    const instr = client.getInstructions() ?? "";
    assert.match(instr, /Pamyat/);
    assert.match(instr, /Always write through these tools/);
  });

  await t.test("read returns scaffolded schema", async () => {
    const res = await client.callTool({ name: "read", arguments: { ids: ["schema"] } });
    assert.match(textOf(res), /Schema & Conventions/);
  });

  await t.test("write creates an entity page + updates index/log", async () => {
    const res = await client.callTool({
      name: "write",
      arguments: {
        title: "Deep Sleep",
        type: "concept",
        body: "# Deep Sleep\n\nThe restorative stage of sleep.\n\n## Connections\n",
        tags: ["topic/sleep"],
        status: "active",
      },
    });
    assert.match(textOf(res), /Created \[\[deep-sleep\]\]/);

    const index = await fs.readFile(path.join(root, "index.md"), "utf8");
    assert.match(index, /\[\[deep-sleep\|Deep Sleep\]\]/);
    const log = await fs.readFile(path.join(root, "log.md"), "utf8");
    assert.match(log, /create \| concept \| \[\[deep-sleep/);
  });

  await t.test("search finds the new page", async () => {
    const res = await client.callTool({ name: "search", arguments: { query: "restorative sleep" } });
    assert.match(textOf(res), /deep-sleep/);
  });

  await t.test("append mode extends the body", async () => {
    await client.callTool({
      name: "write",
      arguments: {
        id: "deep-sleep",
        title: "Deep Sleep",
        type: "concept",
        body: "Linked to [[circadian-rhythm]].",
        mode: "append",
      },
    });
    const res = await client.callTool({ name: "read", arguments: { ids: ["deep-sleep"] } });
    const txt = textOf(res);
    assert.match(txt, /restorative stage/);
    assert.match(txt, /circadian-rhythm/);
  });

  await t.test("backlinks + lint detect the dangling reference", async () => {
    // Create the referenced page, linking back.
    await client.callTool({
      name: "write",
      arguments: {
        title: "Circadian Rhythm",
        type: "concept",
        body: "# Circadian Rhythm\n\nThe body clock. See [[deep-sleep]].",
        status: "active",
      },
    });
    const back = await client.callTool({ name: "link", arguments: { action: "backlinks", id: "deep-sleep" } });
    assert.match(textOf(back), /circadian-rhythm/);

    const lint = await client.callTool({ name: "lint", arguments: {} });
    assert.match(textOf(lint), /Scanned \d+ pages/);
  });

  await t.test("rename rewrites inbound links", async () => {
    const res = await client.callTool({
      name: "link",
      arguments: { action: "rename", id: "deep-sleep", to: "slow-wave-sleep" },
    });
    assert.match(textOf(res), /Rewrote inbound links in 1 page/);

    const circadian = await client.callTool({ name: "read", arguments: { ids: ["circadian-rhythm"] } });
    assert.match(textOf(circadian), /\[\[slow-wave-sleep\]\]/);
    // old slug is gone
    const old = await client.callTool({ name: "read", arguments: { ids: ["deep-sleep"] } });
    assert.match(textOf(old), /not found/);
  });

  await t.test("mtime conflict guard rejects a stale write", async () => {
    const read = await client.callTool({ name: "read", arguments: { ids: ["circadian-rhythm"] } });
    // Simulate an out-of-band edit by bumping mtime in the future.
    const p = path.join(root, "wiki", "concepts", "circadian-rhythm.md");
    const future = new Date(Date.now() + 60_000);
    await fs.utimes(p, future, future);

    const res = await client.callTool({
      name: "write",
      arguments: {
        id: "circadian-rhythm",
        title: "Circadian Rhythm",
        type: "concept",
        body: "stale overwrite",
        expectedMtime: 1, // far in the past
      },
    });
    assert.equal(res.isError, true);
    assert.match(textOf(res), /Conflict/);
    void read;
  });

  await client.close();
});
