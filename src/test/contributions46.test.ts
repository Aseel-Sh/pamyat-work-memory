import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Vault } from "../vault.js";
import { CaptureEngine, CaptureResult } from "../capture.js";
import { enumerateContributions, readContributionRecords } from "../contributions.js";
import { reviewQueue } from "../capture-cli.js";
import { revision, retrieve } from "../retrieval.js";
import { captureBlock, captureSchema, editExisting } from "../capture-model.js";
import { projects } from "../evaluation/fixture.js";
import { workflowFixture } from "../evaluation/workflow-fixture.js";
const first={title:"Certificate validation work",content:"Fictional Dev implemented isolated validation tests; production outcome remains unknown.",category:"work_log",projects:["ALN"],evidence:"user_reported",source:{type:"current_conversation"},operation:"create",decisionReason:"An individual event differs from the architecture source.",contribution:{id:"aurora-validation",eventId:"event-one",taskReference:"FICTION-42",actor:"Fictional Dev",attribution:"individual",date:"2026-11-18",status:"ongoing",individualContribution:"Added isolated tests.",skills:["certificate validation"]}};
async function fixture(t:{after(fn:()=>Promise<unknown>):void},readOnly=false){const root=await fs.mkdtemp(path.join(os.tmpdir(),"pamyat-professional46-"));t.after(()=>fs.rm(root,{recursive:true,force:true}));const vault=await Vault.open(root,{workMode:true,readOnly,projects});return {root,vault,engine:new CaptureEngine(vault)};}
async function save(engine:CaptureEngine,p:CaptureResult){assert.equal(p.status,"proposed",JSON.stringify(p));assert.equal((await engine.approveLocally(String(p.id),String(p.fingerprint))).status,"reviewed");assert.equal((await engine.apply(String(p.id))).status,"applied");return String(p.path);}
test("contribution identity persists across sessions and changed wording becomes a reviewed progress event",async t=>{
 const {vault,engine}=await fixture(t);const p=await engine.capture(first),relative=await save(engine,p);
 assert.equal((await engine.capture(first)).status,"duplicate");assert.equal((await engine.capture({...first,content:"Different wording about this same event."})).status,"review_required");
 const page=(await vault.load(relative))!;
 const next={...first,content:"The same task now has a verified isolated test outcome.",operation:"append_section",target:{path:relative,revision:revision(page)},contribution:{...first.contribution,eventId:"event-two",updateOf:"event-one",status:"completed",date:"2026-11-19",outcomes:["Isolated tests passed; production unverified."]}};
 await save(engine,await engine.capture(next));const result=await enumerateContributions(vault,{from:"2026-11-18",to:"2026-11-19"});assert.equal(result.status,"ok");assert.equal(result.total,2);
 assert.deepEqual(result.records!.map(x=>x.record.contribution.id),["aurora-validation","aurora-validation"]);assert.equal(result.records![1].record.contribution.status,"completed");
 assert.equal(readContributionRecords((await vault.load(relative))!).entries.length,2);
});
test("same task reference with a different identity is surfaced for comparison rather than merged",async t=>{
 const {engine}=await fixture(t);await save(engine,await engine.capture(first));
 const response=await engine.capture({...first,decisionReason:undefined,title:"Another task description",contribution:{...first.contribution,id:"another-task"}});assert.equal(response.status,"review_required");
 const separate=await engine.capture({...first,title:"Independent subtask",content:"The engineer separately investigated access logging.",contribution:{...first.contribution,id:"independent-subtask",eventId:"subtask-one",individualContribution:"Investigated logging."}});assert.equal(separate.status,"proposed");
});
test("structured enumeration is deterministic, paginated and invalidates changed snapshots",async t=>{
 const {vault,engine,root}=await fixture(t);const relative=await save(engine,await engine.capture(first));let page=(await vault.load(relative))!;
 await save(engine,await engine.capture({...first,operation:"append_section",target:{path:relative,revision:revision(page)},content:"The investigation is blocked on access.",contribution:{...first.contribution,eventId:"event-two",dateRange:{start:"2026-11-19",end:"2026-11-21"},date:undefined,status:"blocked"}}));
 const a=await enumerateContributions(vault,{from:"2026-11-18",to:"2026-11-20",limit:1});assert.equal(a.records!.length,1);assert.ok(a.nextCursor);
 const b=await enumerateContributions(vault,{from:"2026-11-18",to:"2026-11-20",limit:1,cursor:a.nextCursor});assert.equal(b.records![0].record.contribution.eventId,"event-two");assert.equal(b.nextCursor,null);
 await fs.appendFile(path.join(root,relative),"\nHuman edit.\n");assert.equal((await enumerateContributions(vault,{from:"2026-11-18",to:"2026-11-20",cursor:a.nextCursor})).status,"stale_cursor");
});
test("unknown dates, legacy logs, malformed records and exclusions are explicitly visible",async t=>{
 const {vault,engine,root}=await fixture(t,true);
 await fs.writeFile(path.join(root,"Worklog.md"),"# Work log\nAn old entry has no reliable actor/date metadata.\n");
 await fs.writeFile(path.join(root,"Broken.md"),"# Broken\n```pamyat-contribution\n{broken}\n```\n");
 const r=await enumerateContributions(vault,{from:"2026-01-01",to:"2026-12-31"});assert.equal(r.completeness!.legacyCount,1);assert.equal(r.completeness!.recordsWellFormed,false);assert.equal(r.completeness!.issues.length,1);assert.equal((await engine.capture(first)).status,"read_only");assert.ok(!(await fs.readdir(root)).includes(".pamyat"));
});
test("team and shared attribution, changed dates and unknown outcomes are retained without invented evidence",async t=>{
 const {vault,engine}=await fixture(t);await save(engine,await engine.capture({...first,contribution:{...first.contribution,date:undefined,attribution:"shared",status:"planned",outcomes:undefined}}));
 const r=await enumerateContributions(vault,{from:"2026-11-01",to:"2026-11-30"});assert.equal(r.completeness!.unknownDateCount,1);assert.equal(r.records![0].record.contribution.attribution,"shared");assert.equal(r.records![0].record.verification,undefined);assert.equal(r.records![0].record.contribution.date,undefined);
});
test("concurrent proposals cannot create the same contribution identity in two notes",async t=>{
 const {engine}=await fixture(t);const a=await engine.capture(first),b=await engine.capture({...first,title:"Alternative certificate note",content:"A differently worded version of the same task."});
 await save(engine,a);assert.equal(b.status,"proposed");await engine.approveLocally(String(b.id),String(b.fingerprint));assert.equal((await engine.apply(String(b.id))).status,"stale_revision");
});
test("review queue grants exact individual receipts, persists rejection, skips and reports staleness",async t=>{
 const {engine,vault,root}=await fixture(t);const proposals=[];
 for(let i=0;i<3;i++)proposals.push(await engine.capture({...first,title:"Task "+i,content:"Distinct fictional progress "+i,contribution:{...first.contribution,id:"task-"+i,eventId:"event-one",taskReference:undefined}}));
 let index=0;const outcomes=await reviewQueue(engine,proposals.map(p=>String(p.id)),async p=>["approve "+p.fingerprint,"reject "+p.fingerprint,"skip"][index++]);
 assert.deepEqual(outcomes.map(r=>r.status),["reviewed","rejected","skipped"]);assert.equal((await engine.apply(String(proposals[0].id))).status,"applied");assert.equal((await engine.apply(String(proposals[1].id))).status,"rejected");assert.equal((await engine.apply(String(proposals[2].id))).status,"review_required");
});
test("queue CLI rejects noninteractive confirmation without granting receipts",async t=>{
 const {engine,root}=await fixture(t);const p=await engine.capture(first),config=path.join(root,"work.local.json");await fs.writeFile(config,JSON.stringify({vaultPath:root,readOnly:false,projects}));
 const child=spawnSync(process.execPath,[fileURLToPath(new URL("../index.js",import.meta.url)),"capture-queue",String(p.id),"--config",config],{encoding:"utf8",input:"approve "+p.fingerprint+"\n"});assert.notEqual(child.status,0);assert.match(child.stderr,/interactive local terminal/);assert.equal((await engine.apply(String(p.id))).status,"review_required");
});
test("explicit metadata and record projects beat references; folders support unmigrated notes",async t=>{
 const {vault,root}=await fixture(t);await fs.writeFile(path.join(root,"Cedar.md"),'---\nprojects: [cedar]\n---\n# Cedar Harbor\nALN routing architecture. '+"Aurora Lantern is mentioned. ".repeat(40));
 assert.equal((await retrieve(vault,{query:"routing architecture",project:"ALN"})).results.length,0);
 await fs.mkdir(path.join(root,"Mapped"));await fs.writeFile(path.join(root,"Mapped/Loose.md"),"# Existing local note\nRouting architecture uses signed envelopes.\n");vault.options.projects=projects.map(p=>p.id==="aurora"?{...p,folders:["Mapped"]}:p);
 assert.ok((await retrieve(vault,{query:"routing architecture",project:"ALN"})).results.some(p=>p.relPath==="Mapped/Loose.md"));
 const r=captureSchema.parse({...first,projects:["cedar"],title:"Cedar payload"});await fs.writeFile(path.join(root,"Mixed.md"),'---\nprojects: [aurora]\n---\n# Shared note\n'+captureBlock(r,"a".repeat(64),"2026-11-18T00:00:00Z"));
 const cedar=await retrieve(vault,{query:"isolated validation tests",project:"CDH"});assert.ok(cedar.results.some(h=>h.relPath==="Mixed.md"));
 const aurora=await retrieve(vault,{query:"isolated validation tests",project:"ALN"});assert.ok(!aurora.results.some(h=>h.relPath==="Mixed.md"));
});
test("weak candidates remain distinguishable and exact phrases/partial record boundaries fail safely",async t=>{
 const {root,vault}=await fixture(t);await fs.writeFile(path.join(root,"Doc.md"),"# Unique telemetry\nThe collector stores signed envelopes.\n");
 const r=await retrieve(vault,{query:"collector quantum calibration"});assert.equal(r.status,"weak_candidates");assert.equal(r.results.length,0);assert.ok(r.weakCandidates?.length);
 assert.equal((await retrieve(vault,{query:'"collector flux capacitor"'})).results.length,0);
 const c=captureSchema.parse({...first,content:"### Nested\nSome old managed information."}),block=captureBlock(c,"a".repeat(64),"2026-11-18T00:00:00Z");await fs.writeFile(path.join(root,"Managed.md"),"# Managed\n"+block);const p=(await vault.load("Managed.md"))!;
 assert.throws(()=>editExisting(p,{...c,operation:"replace_section",target:{path:"Managed.md",revision:revision(p),headings:["Managed",c.title,"Nested"]}},"replacement",4000),/partial capture record/);
});

test("MCP contribution enumeration is read-only, bounded and exposes completeness",async t=>{
 const f=await workflowFixture(true);t.after(f.close);
 const tools=(await f.client.listTools()).tools.map(t=>t.name);
 assert.ok(tools.includes("contributions"));assert.ok(!tools.includes("write")&&!tools.includes("log"));
 const r=await f.call<Awaited<ReturnType<typeof enumerateContributions>>>("contributions",{from:"2026-01-01",to:"2026-12-31",limit:1,maxContextChars:2048});
 assert.equal(r.status,"ok");assert.equal(r.total,0);assert.equal(r.completeness!.dateRangeComplete,true);
 assert.ok(JSON.stringify(r).length<=2048);
});

test("conflicting event identities remain disclosed across date filters and mirrored events deduplicate",async t=>{
 const {engine,vault,root}=await fixture(t);const relative=await save(engine,await engine.capture(first));
 const page=(await vault.load(relative))!;await fs.writeFile(path.join(root,"Mirror.md"),page.rawContent!);
 let r=await enumerateContributions(vault,{from:"2026-11-01",to:"2026-11-30"});assert.equal(r.total,1);assert.ok(r.completeness!.issues.some(i=>i.reason.startsWith("Mirrored")));
 await fs.writeFile(path.join(root,"Mirror.md"),page.rawContent!.replaceAll('"date": "2026-11-18"','"date": "2025-01-01"'));
 r=await enumerateContributions(vault,{from:"2026-11-01",to:"2026-11-30"});assert.equal(r.total,1);assert.equal(r.completeness!.dateRangeComplete,false);assert.ok(r.completeness!.issues.some(i=>i.reason.startsWith("Conflicting")));
});

test("queue expiry and stale sources cannot grant applicable authorization",async t=>{
 const {engine,vault,root}=await fixture(t);const p=await engine.capture(first);
 const expired=new CaptureEngine(vault,{now:()=>Date.now()+3*86400000});let prompts=0;
 const outcomes=await reviewQueue(expired,[String(p.id)],async()=>{prompts++;return "skip";});assert.equal(outcomes[0].status,"expired");assert.equal(prompts,0);
 const relative=await save(engine,p),page=(await vault.load(relative))!;
 const change=await engine.capture({...first,operation:"append_section",target:{path:relative,revision:revision(page)},contribution:{...first.contribution,eventId:"changed",updateOf:"event-one"}});
 await fs.appendFile(path.join(root,relative),"\nExternal change.\n");
 const stale=await reviewQueue(engine,[String(change.id)],async preview=>"approve "+preview.fingerprint);assert.equal(stale[0].status,"stale_revision");
});

test("professional progress history cannot be deleted by a section replacement",async t=>{
 const {engine,vault}=await fixture(t);const relative=await save(engine,await engine.capture(first)),page=(await vault.load(relative))!;
 const update=captureSchema.parse({...first,operation:"replace_section",target:{path:relative,revision:revision(page),headings:[first.title,first.title]},contribution:{...first.contribution,eventId:"replacement",updateOf:"event-one"}});
 assert.throws(()=>editExisting(page,update,"replacement",12000),/append-only/);
});

test("overlapping project names, abbreviations, multi-membership and extensive references retain explicit precedence",async t=>{
 const {root,vault}=await fixture(t);vault.options.projects=[...projects,{id:"aurora-loom",name:"Aurora Lantern Loom",aliases:[],abbreviations:["ALNL"],relationships:[]}];
 await fs.writeFile(path.join(root,"Loom.md"),'# Aurora Lantern Loom\nALNL architecture uses a thread ledger.\n');
 let r=await retrieve(vault,{project:"ALN",query:"thread ledger"});assert.equal(r.results.length,0);
 r=await retrieve(vault,{project:"ALNL",query:"thread ledger"});assert.equal(r.results[0].relPath,"Loom.md");
 await fs.writeFile(path.join(root,"Joint.md"),'---\nprojects: [aurora, cedar]\n---\n# Joint maintenance\nRouting architecture verifies signed envelopes.\n'+"Aurora Lantern Loom is referenced only. ".repeat(80));
 for(const project of ["ALN","CDH"]){r=await retrieve(vault,{project,query:"routing architecture"});assert.ok(r.results.some(h=>h.relPath==="Joint.md"));}
 r=await retrieve(vault,{project:"ALNL",query:"routing architecture"});assert.ok(!r.results.some(h=>h.relPath==="Joint.md"));
});

test("date enumeration traverses every page independently of lexical top-k and discloses exclusions",async t=>{
 const {root,vault}=await fixture(t);vault.options.excludeFolders=["Private"];
 const record=(i:number)=>"```pamyat-contribution\n"+JSON.stringify({version:1,projects:["aurora"],evidenceStatus:"user_reported",capturedAt:"2026-11-20T00:00:00Z",contribution:{id:"dated-task-"+i,eventId:"first",date:"2026-11-18",attribution:"individual",status:"completed"}})+"\n```\n";
 await fs.writeFile(path.join(root,"Dated.md"),"# Fictional dated records\n"+Array.from({length:31},(_,i)=>record(i)).join("\n"));
 await fs.mkdir(path.join(root,"Private"));await fs.writeFile(path.join(root,"Private/Hidden.md"),record(99));
 const ids=new Set<string>();let cursor:string|undefined;
 do{const page=await enumerateContributions(vault,{from:"2026-11-01",to:"2026-11-30",limit:7,cursor,maxContextChars:4096});assert.equal(page.total,31);assert.equal(page.completeness!.dateRangeComplete,true);assert.deepEqual(page.completeness!.exclusions,["Private"]);assert.ok(JSON.stringify(page).length<=4096);for(const entry of page.records!)ids.add(entry.record.contribution.id);cursor=page.nextCursor??undefined;}while(cursor);
 assert.equal(ids.size,31);assert.ok(!ids.has("dated-task-99"));
});
