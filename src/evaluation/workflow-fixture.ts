/** Scripted fictional client interactions, not an LLM router or runtime feature. */
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Vault } from "../vault.js";
import { CaptureEngine, CaptureResult } from "../capture.js";
import { loadConfig } from "../config.js";
import { RetrievalResponse, PassageResult } from "../retrieval.js";
import { projects } from "./fixture.js";

export const projectPath = "Work/Projects/aurora.md";
export const incidentPath = "Work/Troubleshooting/retry-cache.md";
export const meetingPath = "Work/Meetings/2026-11-18-review.md";
export const originals = {
  [projectPath]: '---\n# Human metadata stays intact\ntype: entity\nprojects: [aurora]\nowner: "Fictional Platform Team"\n---\n# Aurora Lantern\n\n## Gateway overview\nSource-supported: ALN routes signed envelopes through a ledger worker.\nDocumented date: 2026-11-17.\n\n## Earlier decision\nPlanned: Retain the old routing decision until migration is verified.\n',
  [incidentPath]: '---\ntype: synthesis\nprojects: [aurora]\n---\n# ALN envelope-409 troubleshooting\n\n## Symptoms\nFictional worker version 3.2 returned envelope-409 after credential rotation.\n\n## Verified solution\nConfirmed: Clearing the fictional stale credential cache restored the local test worker.\nVerification: The submitted isolated test repeated three requests successfully on 2026-11-17. Production outcome is unknown.\n',
  [meetingPath]: '---\ntype: source\nprojects: [aurora]\ndate: 2026-11-18\n---\n# Aurora review\n\n## Decisions\nPlanned: ALN will validate signed envelopes before queue persistence.\n\n## Actions and questions\nFictional Mira will investigate queue diagnostics. The platform team owns rollout planning.\nOpen question: Who reviews failed-envelope retention?\n',
};
export interface CallMeasurement { tool: string; argumentChars: number; responseChars: number; responseBytes: number; toolTextChars: number }
export async function workflowFixture(readOnly = false) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-workflows-"));
  const vaultRoot = path.join(root, "fictional-vault"); await fs.mkdir(vaultRoot);
  for (const [rel, content] of Object.entries(originals)) { await fs.mkdir(path.dirname(path.join(vaultRoot, rel)), { recursive: true }); await fs.writeFile(path.join(vaultRoot, rel), content); }
  const config = path.join(root, "fictional.local.json");
  await fs.writeFile(config, JSON.stringify({ vaultPath: vaultRoot, readOnly, projects,
    folders: { entity: "Work/Projects", synthesis: "Work/Knowledge", journal: "Work/Contributions", source: "Work/Meetings" } }));
  const vault = await Vault.open(vaultRoot, await loadConfig(config));
  const engine = new CaptureEngine(vault);
  const client = new Client({ name: "fictional-workflow-evaluation", version: "4.0" });
  try { await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("../index.js", import.meta.url)), "serve", "--config", config] })); }
  catch (error) { await client.close(); await fs.rm(root, { recursive: true, force: true }); throw error; }
  const calls: CallMeasurement[] = [];
  async function call<T = CaptureResult>(name: string, args: Record<string, unknown>): Promise<T> {
    const response = await client.callTool({ name, arguments: args });
    const serialized = JSON.stringify(response);
    const text = (response.content as { text?: string }[]).map((part) => part.text ?? "").join("\n");
    calls.push({ tool: name, argumentChars: JSON.stringify(args).length, responseChars: serialized.length, responseBytes: Buffer.byteLength(serialized), toolTextChars: text.length });
    return JSON.parse(text) as T;
  }
  const search = (query: string) => call<RetrievalResponse>("search", { query, project: "ALN", limit: 3, maxPassagesPerNote: 2, maxExcerptChars: 900, maxContextChars: 6500 });
  async function fresh(rel: string, query = "ALN"): Promise<PassageResult> {
    const result = await search(query);
    const passage = result.results.find((hit) => hit.relPath === rel)?.passages[0];
    assert.ok(passage, `Fictional source missing from bounded search: ${rel}`);
    return call<PassageResult>("read", { passage: { path: rel, startLine: passage.startLine, endLine: passage.endLine, revision: passage.revision, contextLines: 0, maxChars: 2400 } });
  }
  async function approve(proposal: CaptureResult) {
    // Test-only trusted local function simulation, not an autonomous CLI approval.
    assert.equal(proposal.status, "proposed", JSON.stringify(proposal));
    assert.equal((await engine.approveLocally(String(proposal.id), String(proposal.fingerprint))).status, "reviewed");
  }
  const apply = (proposal: CaptureResult) => call("apply", { request: { id: proposal.id, fingerprint: proposal.fingerprint } });
  const close = async () => { await client.close(); await fs.rm(root, { recursive: true, force: true }); };
  return { root, vaultRoot, config, vault, engine, client, calls, call, search, fresh, approve, apply, close };
}
export const userFact = { title: "Fictional Meridian renderer", content: "ALN's fictional Meridian renderer can preview a signed envelope without submitting it to the ledger.",
  category: "architecture", projects: ["ALN"], source: { type: "current_conversation" }, evidence: "user_reported", state: "unknown",
  operation: "create", decisionReason: "A distinct renderer topic was compared with the existing project overview and troubleshooting sources." };
export const clarification = { title: "Envelope validation clarification", content: "The user reports that ALN validates envelope signatures before dispatch; deployment verification remains unknown.",
  category: "architecture", projects: ["ALN"], source: { type: "user_explanation" }, evidence: "user_reported", state: "unknown", operation: "clarification" };
export const contribution = { title: "Envelope diagnostics contribution", content: "Date: 2026-11-18. Individual contribution: the user inspected the fictional envelope validation path. Outcome: documented the entry points; no production fix was delivered. Learning: request validation boundaries. Blocker: rollout ownership remains unknown. Remaining work: test the candidate diagnostics. Status: investigation ongoing. The platform team's rollout is a separate team activity.",
  category: "work_log", projects: ["ALN"], source: { type: "current_conversation" }, evidence: "user_reported", state: "unknown", eventDate: "2026-11-18",
  operation: "create", decisionReason: "A dated individual investigation record is distinct from architecture and team rollout notes." };
