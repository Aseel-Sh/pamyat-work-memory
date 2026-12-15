import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Vault } from '../vault.js';
import { CaptureEngine } from '../capture.js';
import { revision, retrieve } from '../retrieval.js';
import { meaningfulContent, candidateMatches } from '../capture-usability.js';

const fact = {title:'Amber beacon drill',content:'The amber beacon rehearsal used two paper checklists.',category:'workflow',projects:['ALN'],evidence:'user_reported',source:{type:'current_conversation'},operation:'create'};
async function fixture(t: {after(fn:()=>Promise<void>):void}, mode: 'convenient'|'review' = 'convenient', readOnly = false) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'pamyat-pilot-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'Projects'));
  await fs.writeFile(path.join(root,'Projects/aurora.md'),'---\ntitle: Aurora Lantern\ntype: entity\nprojects: [aurora]\n---\n# Aurora Lantern\nGateway overview.\n');
  const vault = await Vault.open(root,{workMode:true,readOnly,projects:[{id:'aurora',name:'Aurora Lantern',aliases:[],abbreviations:['ALN'],relationships:[]}],capture:{mode},indexPath:'.pamyat/index.md',logPath:'.pamyat/log.md'});
  return {root,vault,engine:new CaptureEngine(vault)};
}

test('convenient requested capture applies, preserves evidence/markers, links an existing overview and deduplicates',async t=>{
  const {root,vault,engine}=await fixture(t);
  await fs.unlink(path.join(root,'Projects/aurora.md'));
  await fs.writeFile(path.join(root,'Projects/aurora-overview.md'),'# Aurora Lantern\n\nGateway overview.\n');
  const r=await engine.capture(fact);assert.equal(r.status,'applied',JSON.stringify(r));
  const raw=await fs.readFile(path.join(root,String(r.path)),'utf8');
  assert.ok(raw.includes('[[Projects/aurora-overview]]'));assert.ok(raw.includes('%%\n<!-- pamyat:capture:'));
  assert.equal(raw.split('## Amber beacon drill').length,1);assert.ok(raw.includes('Evidence status: user_reported'));
  const page=(await vault.load(String(r.path)))!;
  const hits=await retrieve(vault,{query:'amber beacon paper checklists'});
  assert.ok(JSON.stringify(hits).includes('user_reported'));
  assert.ok(page.rawContent!.includes('<!-- pamyat:end:'));
  assert.equal((await engine.capture(fact)).status,'duplicate');
});

test('convenient consequential change requires exact chat confirmation and refuses stale targets',async t=>{
  const {vault,engine,root}=await fixture(t);
  const p=(await vault.load('Projects/aurora.md'))!;
  const request={...fact,operation:'decision_update',title:'Routing decision',content:'Decision: retain synchronous routing.',target:{path:p.relPath,revision:revision(p)}};
  const proposed=await engine.capture(request);assert.equal(proposed.status,'proposed',JSON.stringify(proposed));
  assert.equal((await engine.apply(String(proposed.id))).status,'review_required');
  assert.equal((await engine.apply(String(proposed.id),undefined,{fingerprint:'a'.repeat(64),decision:'confirm'})).status,'rejected');
  await fs.appendFile(path.join(root,p.relPath),'\nExternal edit.\n');
  assert.equal((await engine.apply(String(proposed.id),undefined,{fingerprint:String(proposed.fingerprint),decision:'confirm'})).status,'stale_revision');
  const fresh=(await vault.load(p.relPath))!;
  const again=await engine.capture({...request,target:{path:p.relPath,revision:revision(fresh)}});
  assert.equal((await engine.apply(String(again.id),undefined,{fingerprint:String(again.fingerprint),decision:'confirm'})).status,'applied');
  const records=await fs.readdir(path.join(root,'.pamyat/capture/chat-confirmations'));assert.equal(records.length,1);
  await assert.rejects(fs.access(path.join(root,'.pamyat/capture/approvals',String(again.id)+'.json')));
});

test('disguised consequential wording and uncertain operations stay proposed; strict and read-only remain enforced',async t=>{
  const {engine,vault}=await fixture(t);
  for(const request of [{...fact,content:'This replaces the prior routing decision.'},{...fact,title:'Replacement',operation:'clarification',target:{path:'Projects/aurora.md',revision:revision((await vault.load('Projects/aurora.md'))!)}}]) {
    const r=await engine.capture(request);assert.equal(r.status,'proposed',JSON.stringify(r));
  }
  const strict=await fixture(t,'review');const r=await strict.engine.capture(fact);
  assert.equal(r.status,'proposed');assert.equal((await strict.engine.apply(String(r.id),undefined,{fingerprint:String(r.fingerprint),decision:'confirm'})).status,'rejected');
  assert.equal((await strict.engine.apply(String(r.id))).status,'review_required');
  const ro=await fixture(t,'convenient',true);assert.equal((await ro.engine.capture(fact)).status,'read_only');await assert.rejects(fs.access(path.join(ro.root,'.pamyat')));
});

test('convenient hypothesis appends and new personal work apply, while history changes and goals require confirmation',async t=>{
  const {engine,vault}=await fixture(t);
  const created=await engine.capture(fact);
  const page=(await vault.load(String(created.path)))!;
  const added=await engine.capture({...fact,title:'Violet gauge investigation',content:'A violet gauge might explain the remaining oscillation; this is untested.',evidence:'hypothesis',operation:'append_section',target:{path:page.relPath,revision:revision(page)}});
  assert.equal(added.status,'applied',JSON.stringify(added));
  const contribution={id:'quartz-study',eventId:'inspection',attribution:'individual',status:'ongoing',date:'2026-11-20',individualContribution:'Inspected quartz sensor tolerances.'};
  const work={title:'Quartz sensor inspection',content:'Inspected quartz sensor tolerances.',category:'work_log',projects:['ALN'],evidence:'user_reported',contribution};
  const saved=await engine.capture(work);assert.equal(saved.status,'applied',JSON.stringify(saved));
  const current=(await vault.load(String(saved.path)))!;
  const progress=await engine.capture({...work,title:'Quartz follow-up',content:'The quartz inspection is now complete.',operation:'append_section',target:{path:current.relPath,revision:revision(current)},contribution:{...contribution,eventId:'finish',updateOf:'inspection',status:'completed'}});
  assert.equal(progress.status,'proposed',JSON.stringify(progress));assert.equal((await engine.apply(String(progress.id))).status,'review_required');
  const goal=await engine.capture({title:'Study zircon response',content:'A possible zircon study.',category:'professional',projects:['ALN'],goal:{id:'zircon',eventId:'suggestion',title:'Study zircon response',origin:'ai_suggested',agreement:'suggested',status:'proposed'}});
  assert.equal(goal.status,'proposed',JSON.stringify(goal));
});

test('candidate admission and snippets ignore structured project boilerplate but retain meaningful overlap',()=>{
  const raw='## Goal\n<!-- pamyat:capture:abc -->\nEvidence status: user_reported\nProjects: ["aurora"]\n```pamyat-goal\n{"goal":"amber beacon"}\n```\nStudy queue leases.';
  assert.equal(candidateMatches(raw,'Amber beacon aurora',['aurora']),false);
  assert.equal(candidateMatches(raw,'Study queue leases',['aurora']),true);
  assert.ok(!meaningfulContent(raw).includes('pamyat:'));assert.ok(!meaningfulContent(raw).includes('Evidence status'));
});

test('validated links can apply while an append overlapping established facts requires confirmation',async t=>{
  const {engine,vault,root}=await fixture(t);
  const saved=await engine.capture(fact);
  const current=(await vault.load(String(saved.path)))!;
  const overview=(await vault.load('Projects/aurora.md'))!;
  const linked=await engine.capture({...fact,title:'Overview reference',content:'See the project overview for gateway context.',operation:'add_link',target:{path:current.relPath,revision:revision(current)},relevantNotes:[{path:overview.relPath,revision:revision(overview)}]});
  assert.equal(linked.status,'applied',JSON.stringify(linked));
  await fs.appendFile(path.join(root,current.relPath),'\nConfirmed: Gateway uses synchronous routing.\n');
  const changed=(await vault.load(current.relPath))!;
  const disguised=await engine.capture({...fact,title:'Routing behavior',content:'Gateway uses asynchronous routing.',operation:'append_section',target:{path:changed.relPath,revision:revision(changed)}});
  assert.equal(disguised.status,'proposed',JSON.stringify(disguised));
  assert.ok((disguised.reviewReasons as string[]).includes('overlap with established knowledge requires confirmation'));
});
