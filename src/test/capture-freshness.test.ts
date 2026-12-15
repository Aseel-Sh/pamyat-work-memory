import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { Vault } from '../vault.js';
import { CaptureEngine } from '../capture.js';
import { revision } from '../retrieval.js';

const request = {title:'Blue lantern drill',content:'The rehearsal used a printed checklist at the east station before inspecting sapphire calibration.',category:'workflow',operation:'create',evidence:'user_reported',conflict:true,decisionReason:'A distinct fictional rehearsal is compared with the existing calibration references.'};
async function fixture(t:{after(fn:()=>Promise<void>):void}) {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'pamyat-freshness-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  // Conflict makes the request consequential independently of merely related context.
  // These anchors occur beyond the old eight-token preparation query. More than
  // five notes also catch dependence on ranked result caps and candidate ordering.
  for(let i=0;i<8;i++) await fs.writeFile(path.join(root,`reference-${i}.md`),`# Reference ${i}\nSapphire calibration uses an isolated gauge.\n`);
  const vault=await Vault.open(root,{workMode:true,readOnly:false,capture:{mode:'convenient'},indexPath:'.pamyat/index.md',logPath:'.pamyat/log.md'});
  return {root,vault,engine:new CaptureEngine(vault)};
}
async function confirmed(engine:CaptureEngine,proposal:{[key:string]:unknown}) {
  // Synthetic model confirmation, only within a disposable regression fixture.
  return engine.apply(String(proposal.id),String(proposal.fingerprint),{fingerprint:String(proposal.fingerprint),decision:'confirm'});
}

test('unchanged confirmed proposal succeeds with complete full-query candidate baseline despite cap/order changes',async t=>{
  const {root,vault,engine}=await fixture(t);
  const p=await engine.capture(request);assert.equal(p.status,'proposed',JSON.stringify(p));
  assert.equal((p.candidates as unknown[]).length,8);
  assert.equal((await engine.review(String(p.id))).fingerprint,p.fingerprint);
  const original=vault.scanPages.bind(vault);
  vault.scanPages=async()=>{const scan=await original();return {...scan,pages:scan.pages.reverse()};};
  const r=await confirmed(engine,p);assert.equal(r.status,'applied',JSON.stringify(r));
  assert.ok((await fs.readFile(path.join(root,String(r.path)),'utf8')).includes(request.content));
});

test('new or newly relevant evidence and changed supporting source invalidate confirmation',async t=>{
  for(const change of ['new','became-relevant','source']) {
    const {root,vault,engine}=await fixture(t);
    if(change==='became-relevant')await fs.writeFile(path.join(root,'other.md'),'# Other\nJade compass storage.\n');
    const source=(await vault.load('reference-0.md'))!;
    const p=await engine.capture({...request,source:{type:'technical_documentation',note:{path:source.relPath,revision:revision(source)}}});
    assert.equal(p.status,'proposed',JSON.stringify(p));await engine.review(String(p.id));
    if(change==='source')await fs.appendFile(path.join(root,'reference-0.md'),'\nExternal source edit.\n');
    else await fs.writeFile(path.join(root,change==='new'?'new.md':'other.md'),'# Added evidence\nSapphire calibration requires an additional isolation step.\n');
    const r=await confirmed(engine,p);assert.equal(r.status,'stale_revision',JSON.stringify(r));
    await assert.rejects(fs.access(path.join(root,String(p.path))));
  }
});

test('changed target rejects confirmation while unrelated low-risk capture applies automatically',async t=>{
  const {root,vault,engine}=await fixture(t);
  const page=(await vault.load('reference-0.md'))!;
  const p=await engine.capture({...request,operation:'decision_update',target:{path:page.relPath,revision:revision(page)}});
  assert.equal(p.status,'proposed',JSON.stringify(p));await engine.review(String(p.id));
  await fs.appendFile(path.join(root,page.relPath),'\nHuman change preserved.\n');
  assert.equal((await confirmed(engine,p)).status,'stale_revision');
  const r=await engine.capture({title:'Opal compass pouch',content:'An opal compass travels inside a cotton pouch.',category:'concept',operation:'create',evidence:'user_reported'});
  assert.equal(r.status,'applied',JSON.stringify(r));
});
