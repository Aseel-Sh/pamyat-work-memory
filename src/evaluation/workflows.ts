/** Six repeatable SDK traces. No Claude API, model selection or billing measurement. */
import { fileURLToPath } from "node:url";
import path from "node:path";
import { promises as fs } from "node:fs";
import assert from "node:assert/strict";
import { workflowFixture, projectPath, incidentPath, meetingPath, userFact, clarification, contribution, CallMeasurement } from "./workflow-fixture.js";

export async function evaluateWorkflows() {
  const reports = [];
  for (const name of ["simple-project-recall", "previous-troubleshooting-recall", "new-project-fact", "existing-note-update", "organized-meeting", "session-wrap-up"]) {
    const fixture = await workflowFixture();
    const { search, fresh, call, approve, apply } = fixture;
    try {
      if (name === "simple-project-recall") assert.equal((await search("ALN gateway overview")).status, "ok");
      if (name === "previous-troubleshooting-recall") {
        const source = await fresh(incidentPath, "ALN envelope-409 stale credential cache");
        assert.match(source.excerpt, /credential|envelope-409/);
      }
      if (name === "new-project-fact") {
        await search("ALN Meridian renderer preview");
        const proposal = await call("capture", { request: userFact });
        await approve(proposal); assert.equal((await apply(proposal)).status, "applied");
      }
      if (name === "existing-note-update") {
        const target = await fresh(projectPath, "ALN gateway overview");
        const proposal = await call("capture", { request: { ...clarification, target: { path: projectPath, revision: target.revision } } });
        await approve(proposal); assert.equal((await apply(proposal)).status, "applied");
      }
      if (name === "organized-meeting") {
        const source = await fresh(meetingPath, "ALN review Decisions signed envelopes");
        const target = await fresh(projectPath, "ALN gateway overview");
        const proposal = await call("capture", { request: { ...clarification, title: "Meeting validation plan", content: "ALN plans signature validation before queue persistence; implementation has not been verified.",
          source: { type: "meeting_notes", note: { path: meetingPath, revision: source.revision, headings: ["Aurora review", "Decisions"] } },
          evidence: "source_supported", state: "planned", eventDate: "2026-11-18", operation: "decision_update", unresolvedQuestions: ["Who reviews failed-envelope retention?"],
          target: { path: projectPath, revision: target.revision } } });
        await approve(proposal); assert.equal((await apply(proposal)).status, "applied");
      }
      if (name === "session-wrap-up") {
        // One coherent architecture update plus one individual work-log record.
        const target = await fresh(projectPath, "ALN gateway overview");
        const knowledge = await call("capture", { request: { ...clarification, target: { path: projectPath, revision: target.revision } } });
        await search("ALN individual envelope diagnostics contribution 2026-11-18");
        const work = await call("capture", { request: contribution });
        for (const proposal of [knowledge, work]) { await approve(proposal); assert.equal((await apply(proposal)).status, "applied"); }
      }
      const sum = (key: keyof Omit<CallMeasurement, "tool">) => fixture.calls.reduce((n, call) => n + call[key], 0);
      reports.push({ name, mcpCalls: fixture.calls.length, tools: fixture.calls.map((c) => c.tool),
        serializedResponseChars: sum("responseChars"), serializedResponseBytesUTF8: sum("responseBytes"), toolTextChars: sum("toolTextChars"),
        estimatedResponseTokensCharsDiv4: Math.ceil(sum("responseChars") / 4), argumentChars: sum("argumentChars"),
        simulatedLocalConfirmations: name.includes("recall") ? 0 : name === "session-wrap-up" ? 2 : 1 });
    } finally { await fixture.close(); }
  }
  const integration = fileURLToPath(new URL("../../integrations/claude", import.meta.url));
  const persistentChars = (await fs.readFile(path.join(integration, "work-memory.md"), "utf8")).length;
  const skills = await fs.readdir(path.join(integration, "plugin/skills"));
  const skillChars: Record<string, number> = {};
  for (const name of skills) skillChars[name] = (await fs.readFile(path.join(integration, "plugin/skills", name, "SKILL.md"), "utf8")).length;
  return { method: "Deterministic fictional SDK traces; local approval simulated through the trusted engine only in this test harness. No Claude client/model ran.",
    units: "JSON.stringify(CallToolResult).length UTF-16 characters; UTF-8 bytes reported separately. Tokens estimated as ceil(chars/4), not tokenizer/billing counts. Handshake, discovery, model reasoning, requests and skill loading excluded from response totals.",
    node: process.version, platform: process.platform, persistentInstructionChars: persistentChars, estimatedPersistentTokensCharsDiv4: Math.ceil(persistentChars / 4), skillChars, reports };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await evaluateWorkflows(), null, 2));
