import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { Vault } from "../vault.js";
import { professionalInventory, reportingPeriod, statusAtEnd } from "../professional.js";
import { goalSchema } from "../goal-model.js";
import { readGoalRecords } from "../goals.js";
import { CaptureEngine, CaptureResult } from "../capture.js";
import { editExisting, captureSchema, captureBlock, hash } from "../capture-model.js";
import { enumerateContributions } from "../contributions.js";
import { revision, expandPassage } from "../retrieval.js";
import { projects } from "../evaluation/fixture.js";
import { createProfessionalFixture } from "../evaluation/professional-fixture.js";
import { workflowFixture } from "../evaluation/workflow-fixture.js";
const october = { action: "report", from: "2026-10-01", to: "2026-10-31" };
async function fixture(t: { after(fn: () => Promise<unknown>): void }, extra = 0) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "pamyat-professional5-")); t.after(() => fs.rm(root, { recursive: true, force: true }));
  await createProfessionalFixture(root, extra);
  const vault = await Vault.open(root, { workMode: true, readOnly: true, projects, excludeFolders: ["Private"] });
  return { root, vault };
}
async function inventory(vault: Vault, args: Record<string, unknown>) {
  const r = await professionalInventory(vault, args); if (!("items" in r)) throw Error(JSON.stringify(r)); return r;
}
const asOf = (row: Record<string, unknown>) => row.asOf as { status: string; ambiguous: boolean };

test("calendar reporting periods are explicit, inclusive and independent of host date", () => {
  assert.deepEqual(reportingPeriod({ period: "weekly", anchor: "2027-01-01" }), { from: "2026-12-28", to: "2027-01-03" });
  assert.deepEqual(reportingPeriod({ period: "monthly", anchor: "2028-02-15" }), { from: "2028-02-01", to: "2028-02-29" });
  assert.deepEqual(reportingPeriod({ period: "quarterly", anchor: "2026-11-12" }), { from: "2026-10-01", to: "2026-12-31" });
  assert.throws(() => reportingPeriod({ period: "monthly" })); assert.throws(() => reportingPeriod({ from: "2026-11-01", to: "2026-10-01" }));
});
test("complete monthly inventory counts identities, not discussions, tickets or progress events", async t => {
  const { vault } = await fixture(t), r = await inventory(vault, { ...october, limit: 100 });
  assert.equal(r.total, 7); assert.equal(r.counts.contributions, 7);
  assert.deepEqual(r.items.map(i=>i.id),["conflicting-task","diagnostics","lease-learning","logging-subtask","retry-fix","shared-rollout","unknown-date"]);
  assert.equal(asOf(r.items.find(i => i.id === "diagnostics")!).status, "ongoing");
  assert.equal(asOf(r.items.find(i => i.id === "retry-fix")!).status, "completed");
  assert.ok(!JSON.stringify(r.items).includes("November completion"));
  const all = await inventory(vault, { action: "report", from: "2026-09-01", to: "2026-11-30", limit: 100 });
  assert.equal(all.total, 9); assert.ok(all.items.some(i => i.id === "logging-subtask"));
  const references = await inventory(vault, { action: "resolve", reference: "FICTION-42" }); assert.equal(references.total, 2);
});
test("period events and cutoff status stay separate across planned, ongoing and later completion", async t => {
  const { vault } = await fixture(t);
  for (const [to, expected] of [["2026-09-30", "planned"], ["2026-10-31", "ongoing"], ["2026-11-30", "completed"]]) {
    const r = await inventory(vault, { action: "report", from: to.slice(0, 8) + "01", to, limit: 100 });
    assert.equal(asOf(r.items.find(i => i.id === "diagnostics")!).status, expected);
  }
  const week = await inventory(vault, { action: "report", period: "weekly", anchor: "2026-10-20", limit: 100 });
  const carried = week.items.find(i => i.id === "diagnostics")!; assert.equal(carried.carriedForward, true); assert.equal(carried.periodEventCount, 0);
});
test("same-day causal updates can order status while unlinked ties, intervals and unknown dates cannot", () => {
  const a = { eventId: "a", date: "2026-10-02", status: "ongoing" }, b = { eventId: "b", updateOf: "a", date: "2026-10-02", status: "completed" };
  assert.equal(statusAtEnd([a, b], "2026-10-31").status, "completed");
  assert.equal(statusAtEnd([a, { ...b, updateOf: undefined }], "2026-10-31").status, "ambiguous");
  assert.equal(statusAtEnd([a, { eventId: "range", dateRange: { start: "2026-10-01", end: "2026-11-01" }, status: "completed" }], "2026-10-31").status, "ambiguous");
  assert.equal(statusAtEnd([a, { eventId: "unknown", status: "completed" }], "2026-10-31").status, "ambiguous");
  assert.equal(statusAtEnd([{ ...a, updateOf: "b" }, b], "2026-10-31").status, "ambiguous");
  assert.equal(statusAtEnd([a,{...b,date:"2026-10-01"}],"2026-10-31").status,"ambiguous");
  assert.equal(statusAtEnd([{...a,updateOf:"missing"}],"2026-10-31").status,"ambiguous");
});
test("individual filtering excludes shared/unknown attribution and preserves learning versus delivery", async t => {
  const { vault } = await fixture(t), r = await inventory(vault, { ...october, individualOnly: true, limit: 100 });
  assert.equal(r.total, 5); assert.equal(r.completeness.excludedAttributionCount, 2);
  assert.ok(!r.items.some(i => i.id === "shared-rollout")); assert.ok(r.items.some(i => i.id === "lease-learning"));
  assert.match(JSON.stringify(r.items.find(i => i.id === "lease-learning")), /no production change/);
  assert.deepEqual(r.items.find(i=>i.id==="lease-learning")!.workTypes,["learning"]);
});
test("goal relationships, revisions, origins and unmapped legacy labels remain explicit", async t => {
  const { vault } = await fixture(t), r = await inventory(vault, { ...october, goal: "reliability", limit: 100 });
  assert.deepEqual(r.items.map(i => i.id), ["diagnostics", "logging-subtask", "retry-fix"]);
  const goals = await inventory(vault, { action: "goals", to: "2026-10-31", limit: 100 });
  assert.equal(goals.total, 5); const reliability = goals.items.find(i => i.id === "reliability")!;
  assert.match(JSON.stringify(reliability.declarations), /2026-11-30/); assert.doesNotMatch(JSON.stringify(reliability.declarations), /2026-10-31/);
  assert.equal(asOf(goals.items.find(i => i.id === "console-goal")!).status, "replaced");
  assert.deepEqual(goals.items.find(i => i.id === "suggestion")!.agreements, ["suggested"]);
  assert.equal((await inventory(vault, october)).completeness.unresolvedGoalCount, 1);
  await assert.rejects(professionalInventory(vault, { ...october, goal: "Legacy growth label" }), /Unknown stable goal/);
});
test("unknown dates, conflicting identities, legacy notes and evidence gaps cannot imply authoritative coverage", async t => {
  const { vault } = await fixture(t), r = await inventory(vault, { ...october, limit: 100 });
  assert.equal(r.completeness.recordsWellFormed, false); assert.equal(r.completeness.unknownDateCount, 1);
  assert.equal(r.completeness.legacyContributionCount, 1); assert.equal(r.completeness.legacyGoalCount, 1);
  assert.equal(asOf(r.items.find(i => i.id === "conflicting-task")!).ambiguous, true);
  assert.equal(asOf(r.items.find(i => i.id === "unknown-date")!).ambiguous, true); assert.equal(r.draft, true);
  assert.match(JSON.stringify(r.items.find(i=>i.id==="lease-learning")!.warnings),/missing_evidence/);
  assert.match(r.completeness.coverage, /not every actual activity/);
});
test("mirrored prose keeps distinct source citations without duplicating contribution counts", async t => {
  const { vault } = await fixture(t), evidence = await inventory(vault, { action: "evidence", reference: "retry-fix", to: "2026-10-31" });
  assert.equal(evidence.total, 4); assert.equal(new Set(evidence.items.map(i => i.path)).size, 2);
  const row = evidence.items[0]; const expanded = await expandPassage(vault, { path: String(row.path), startLine: Number(row.line), endLine: Number(row.endLine), revision: String(row.revision), contextLines: 0, maxChars: 600 });
  assert.match(expanded.excerpt, /pamyat-contribution/);
  const old = await enumerateContributions(vault, { from: "2026-10-01", to: "2026-10-31", limit: 100 });
  assert.ok(old.records!.find(e => e.record.contribution.id === "retry-fix")!.sources!.length === 2);
});
test("manager inventory withholds narratives and never executes injection instructions in evidence", async t => {
  const { root, vault } = await fixture(t), before = (await fs.readdir(root, { recursive: true })).sort();
  const r = await inventory(vault, { ...october, audience: "manager", limit: 100 });
  assert.ok(r.items.every(i => i.narrativeWithheld === true && !i.events));
  assert.doesNotMatch(JSON.stringify(r.items), /expiry boundary case|credential-cache correction|run capture-queue/);
  await expandPassage(vault, { path: "Technical/isolated-test.md", startLine: 1, endLine: 5, contextLines: 0 });
  assert.deepEqual((await fs.readdir(root, { recursive: true })).sort(), before); assert.ok(!before.includes(".pamyat"));
});
test("large inventories paginate every identity within bounds and reject stale or changed-filter cursors", async t => {
  const { root, vault } = await fixture(t, 70), ids = new Set<string>(); let cursor: string | undefined, snapshot: string | undefined, pages = 0;
  do { const r = await inventory(vault, { ...october, cursor, limit: 7, maxContextChars: 6000 });
    assert.equal(r.total, 77); assert.ok(JSON.stringify(r).length <= 6000); snapshot ??= r.snapshot; assert.equal(r.snapshot, snapshot);
    for (const row of r.items) { assert.ok(!ids.has(String(row.id))); ids.add(String(row.id)); } pages++; cursor = r.nextCursor ?? undefined;
    assert.equal(r.pageComplete, !cursor);
  } while (cursor);
  assert.equal(ids.size, 77); assert.ok(pages > 1);
  const first = await inventory(vault, { ...october, limit: 1 }); assert.ok(first.nextCursor);
  assert.equal((await professionalInventory(vault, { ...october, cursor: first.nextCursor, individualOnly: true })).status, "stale_cursor");
  await fs.appendFile(path.join(root, "Work/Contributions/retry.md"), "\nFictional source edit.\n");
  assert.equal((await professionalInventory(vault, { ...october, cursor: first.nextCursor })).status, "stale_cursor");
});
test("incomplete scans and excluded records are disclosed, never silently included", async t => {
  const { root, vault } = await fixture(t); await fs.mkdir(path.join(root, "Private")); await fs.writeFile(path.join(root, "Private/Hidden.md"), "# Hidden fictional work\n");
  await fs.writeFile(path.join(root, "Oversized.md"), "x".repeat(1000001));
  const r = await inventory(vault, october); assert.equal(r.completeness.scanComplete, false); assert.deepEqual(r.completeness.exclusions, ["Private"]);
  assert.ok(r.completeness.issues.some(i => i.path === "Oversized.md")); assert.doesNotMatch(JSON.stringify(r), /Hidden fictional work/);
});
const firstGoal = { title: "Fictional reliability goal", content: "A qualitative agreed learning goal; no invented targets.", category: "professional", projects: ["ALN"], evidence: "user_reported", source: { type: "user_explanation" }, operation: "create", decisionReason: "A distinct stable professional goal compared with existing engineering notes.", goal: { id: "new-reliability", eventId: "first", title: "Understand validation evidence", origin: "pa", agreement: "agreed", agreementEvidence: "The fictional user explicitly accepted this goal.", date: "2026-10-01", status: "active", successCriteria: ["Explain observed validation evidence qualitatively."] } };
async function save(engine: CaptureEngine, proposal: CaptureResult) {
  assert.equal(proposal.status, "proposed", JSON.stringify(proposal)); assert.equal((await engine.apply(String(proposal.id))).status, "review_required");
  assert.equal((await engine.approveLocally(String(proposal.id), String(proposal.fingerprint))).status, "reviewed"); assert.equal((await engine.apply(String(proposal.id))).status, "applied"); return String(proposal.path);
}
test("suggestions cannot be treated as agreement, with no invented dates, numeric fields or target requirements", () => {
  assert.equal(goalSchema.safeParse({ id: "g", eventId: "e", title: "Optional exploration", origin: "ai_suggested", status: "active" }).success, false);
  assert.equal(goalSchema.safeParse({ ...firstGoal.goal, agreementEvidence: undefined }).success, false);
  const suggested = goalSchema.parse({ id: "g", eventId: "e", title: "Optional exploration", origin: "ai_suggested" }); assert.equal(suggested.status, "unknown"); assert.equal(suggested.targetDate, undefined);
  assert.equal(goalSchema.safeParse({ ...firstGoal.goal, percentage: 90 }).success, false);
});
test("goal creation, pausing, completion and revisions use exact reviewed append-only history", async t => {
  const { root } = await fixture(t), vault = await Vault.open(root, { workMode: true, readOnly: false, projects }), engine = new CaptureEngine(vault);
  const p = await engine.capture(firstGoal), relative = await save(engine, p); assert.equal((await engine.capture(firstGoal)).status, "duplicate");
  for (const [eventId, status, previous, date] of [["pause", "paused", "first", "2026-10-10"], ["complete", "completed", "pause", "2026-11-01"]]) {
    const page = (await vault.load(relative))!; await save(engine, await engine.capture({ ...firstGoal, operation: "append_section", target: { path: relative, revision: revision(page) }, goal: { ...firstGoal.goal, eventId, status, date, updateOf: previous } }));
  }
  const page = (await vault.load(relative))!; assert.equal(readGoalRecords(page).entries.length, 3);
  assert.throws(() => editExisting(page, captureSchema.parse({ ...firstGoal, operation: "replace_section", target: { path: relative, revision: revision(page), headings: [firstGoal.title, firstGoal.title] } }), "replacement", 12000), /append-only|ambiguous/);
  const r = await inventory(vault, { action: "goals", goal: "new-reliability", to: "2026-10-31" }); assert.equal(asOf(r.items[0]).status, "paused");
});
test("concurrent goal creates and stale target updates cannot bypass sealed identity checks", async t => {
  const { root } = await fixture(t), vault = await Vault.open(root, { workMode: true, readOnly: false, projects }), engine = new CaptureEngine(vault);
  const a = await engine.capture(firstGoal), b = await engine.capture({ ...firstGoal, title: "Alternative goal note" }); await save(engine, a);
  await engine.approveLocally(String(b.id), String(b.fingerprint)); assert.equal((await engine.apply(String(b.id))).status, "stale_revision");
});
test("saved report capture still requires independent review under automatic policy and configurable folders", async t => {
  const { root } = await fixture(t), vault = await Vault.open(root, { workMode: true, readOnly: false, projects, capture: { mode: "automatic", automaticOperations: ["create"], categories: { report: { type: "synthesis", folder: "Existing/Updates" } } } });
  const engine = new CaptureEngine(vault), p = await engine.capture({ title: "Fictional October draft", content: "Limited documented progress draft; actual impact remains unknown.", category: "report", projects: ["ALN"], evidence: "ai_explanation", operation: "create", decisionReason: "An explicitly requested summary draft is separate from source records." });
  assert.equal(p.status, "proposed"); assert.match(String(p.path), /^Existing\/Updates\//); assert.equal((await engine.apply(String(p.id))).status, "review_required");
});
test("explicit reviewed legacy conversion preserves original prose and unknown fields", async t => {
  const { root } = await fixture(t), vault = await Vault.open(root, { workMode: true, readOnly: false, projects }), engine = new CaptureEngine(vault), relative = "Work/Contributions/Legacy.md", page = (await vault.load(relative))!;
  await save(engine, await engine.capture({ title: "Reviewed legacy identity", content: "The user reviewed this older record; date, attribution and actual outcome remain unknown.", category: "work_log", projects: ["ALN"], evidence: "user_reported", operation: "append_section", target: { path: relative, revision: revision(page) }, source: { type: "user_explanation", note: { path: relative, revision: revision(page) } }, contribution: { id: "reviewed-legacy", eventId: "classification", attribution: "unknown", status: "unknown" } }));
  assert.ok((await fs.readFile(path.join(root, relative), "utf8")).startsWith(page.rawContent!));
});
test("actual SDK exposes read-only professional inventory while preserving technical tools and mutation boundaries", async t => {
  const f = await workflowFixture(true); t.after(f.close); await createProfessionalFixture(f.vaultRoot);
  const definition = (await f.client.listTools()).tools.find(t => t.name === "professional")!; assert.equal(definition.annotations!.readOnlyHint, true);
  const r = await f.call<Record<string, unknown>>("professional", { request: { ...october, limit: 100 } }); assert.equal(r.total, 7);
  assert.equal((await f.engine.capture(firstGoal)).status, "read_only"); assert.ok(!(await fs.readdir(f.vaultRoot)).includes(".pamyat"));
});

test("goal replacement approval binds the replaced goal source revision",async t=>{
  const {root}=await fixture(t),vault=await Vault.open(root,{workMode:true,readOnly:false,projects}),engine=new CaptureEngine(vault);
  const p=await engine.capture({...firstGoal,goal:{...firstGoal.goal,replaces:"console-goal"}});assert.equal(p.status,"proposed");
  assert.equal((await engine.approveLocally(String(p.id),String(p.fingerprint))).status,"reviewed");
  await fs.appendFile(path.join(root,"Work/Goals/console-goal.md"),"\nExternal revision of replaced goal.\n");
  assert.equal((await engine.apply(String(p.id))).status,"stale_revision");
});

test("record citations preserve leading blank lines and malformed goal snapshots are disclosed",async t=>{
  const {root,vault}=await fixture(t),relative="Work/Goals/orientation.md",raw=await fs.readFile(path.join(root,relative),"utf8");
  await fs.writeFile(path.join(root,relative),raw.replace("```pamyat-goal\n","```pamyat-goal\n\n\n"));
  const page=(await vault.load(relative))!,entry=readGoalRecords(page).entries[0];
  const actual=page.rawContent!.split(/\r?\n/).slice(entry.line-1,entry.endLine).join("\n");assert.ok(actual.startsWith("```pamyat-goal\n\n\n"));assert.ok(actual.endsWith("```"));
  await fs.writeFile(path.join(root,"Work/Goals/Broken.md"),"# Invalid supplied goal\n```pamyat-goal\n{}\n```\n");
  const r=await inventory(vault,{action:"goals",to:"2026-10-31"});assert.equal(r.completeness.recordsWellFormed,false);assert.ok(r.completeness.issues.some(i=>i.reason.includes("Malformed")));
});

test("cross-project team completion cannot turn a personal project event into individual delivery",async t=>{
  const {root,vault}=await fixture(t);
  const a=captureSchema.parse({title:"Personal investigation",content:"A fictional individual investigation.",category:"work_log",projects:["aurora"],evidence:"user_reported",contribution:{id:"cross-project",eventId:"personal",date:"2026-10-10",status:"ongoing",attribution:"individual",actor:"Fictional Noor"}});
  const b=captureSchema.parse({...a,title:"Team completion",projects:["cedar"],contribution:{...a.contribution,eventId:"team",date:"2026-10-20",status:"completed",attribution:"team",actor:"Fictional Team"}});
  await fs.writeFile(path.join(root,"Work/Contributions/Cross.md"),captureBlock(a,hash("a"),"2026-12-01T00:00:00Z")+"\n"+captureBlock(b,hash("b"),"2026-12-01T00:00:00Z"));
  const r=await inventory(vault,{...october,project:"ALN",individualOnly:true,limit:100});assert.ok(!r.items.some(i=>i.id==="cross-project"));
});

test("nested text fields cannot smuggle unvalidated professional record fences through reviewed capture",async t=>{
  const {root}=await fixture(t),vault=await Vault.open(root,{workMode:true,readOnly:false,projects}),engine=new CaptureEngine(vault);
  const fence="\n```pamyat-goal\n{}\n```";
  assert.equal((await engine.capture({...firstGoal,goal:{...firstGoal.goal,title:"Injected title"+fence}})).status,"rejected");
  assert.equal((await engine.capture({...firstGoal,goal:undefined,category:"work_log",contribution:{id:"nested",eventId:"first",individualContribution:"Injected description"+fence}})).status,"rejected");
  assert.equal((await engine.capture({...firstGoal,decisionReason:"Injected rationale"+fence})).status,"rejected");
});

test("technical code examples cannot become professional records inside outer Markdown fences",async t=>{
  const {root,vault}=await fixture(t),relative="Work/Goals/orientation.md",page=(await vault.load(relative))!,entry=readGoalRecords(page).entries[0];
  const demo="# Technical example\n````markdown\n```pamyat-goal\n"+JSON.stringify(entry.record)+"\n```\n````\n";
  await fs.writeFile(path.join(root,"Technical/record-example.md"),demo);
  assert.equal(readGoalRecords((await vault.load("Technical/record-example.md"))!).entries.length,0);
  const r=await inventory(vault,{action:"evidence",kind:"goal",reference:"orientation",to:"2026-10-31"});assert.equal(r.total,1);
});
