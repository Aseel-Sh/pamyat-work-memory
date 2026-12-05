import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, readdir } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { dir, sha, engineering } from './dataset.mjs';
import { score, aggregate, quantile } from './metrics.mjs';
import { bounded, createAdapter, writeVault } from './adapters.mjs';

test('frozen fictional judgments and split integrity are independent of evaluation results',async()=>{
 const raw=await readFile(dir+'engineering.json','utf8'),lock=JSON.parse(await readFile(dir+'freeze.json','utf8')),data=JSON.parse(raw);
 assert.equal(sha(raw),lock.sha256);assert.equal(JSON.stringify(engineering(),null,2)+'\n',raw);
 assert.equal(data.questions.length,194);assert.equal(new Set(data.questions.map(q=>q.id)).size,194);
 assert.equal(data.questions.filter(q=>q.split==='development').length,40);assert.equal(data.questions.filter(q=>q.split==='held-out').length,154);
 const paths=new Set(data.notes.map(n=>n.path));for(const q of data.questions)for(const r of q.relevant){assert.ok(paths.has(r.path));for(const needle of r.needles)assert.ok(data.notes.find(n=>n.path===r.path).content.includes(needle));}
});
test('metrics deduplicate sources, distinguish recall from useful evidence and handle no evidence',()=>{
 const q={relevant:[{path:'a.md',needles:['actual evidence']},{path:'b.md',needles:['second source']}]};
 const s=score(q,['a.md','a.md','wrong.md','b.md'],[{path:'a.md',text:'irrelevant excerpt'}]);
 assert.equal(s.recall1,.5);assert.equal(s.recall5,1);assert.equal(s.precision5,.4);assert.equal(s.evidenceCoverage,0);assert.equal(s.budgetSourceRecall,.5);
 assert.ok(s.ndcg20>0&&s.ndcg20<1);assert.equal(score({relevant:[]},[]).negativeCorrect,1);assert.equal(score({relevant:[]},['a.md']).negativeCorrect,0);
});
test('aggregate excludes negatives from positive retrieval denominators and computes nearest-rank p95',()=>{
 assert.deepEqual(aggregate([{recall5:.5},{negativeCorrect:1},{recall5:1}]),{recall5:.75,negativeCorrect:1});
 assert.equal(quantile(Array.from({length:20},(_,i)=>i+1),.95),19);
});
test('evidence budget never uses gold source labels and never exceeds serialized cap',()=>{
 const notes=[{path:'one.md',content:'## Signature validation\nActual evidence: signed envelopes.'},{path:'two.md',content:'Unrelated office details.'}];
 const e=bounded([{path:'one.md'},{path:'two.md'}],notes,'signature validation',100);assert.ok(JSON.stringify(e).length<=100);assert.equal(e[0].path,'one.md');
});
test('native project request and equal metadata scope adapters preserve source paths',async()=>{
 const data=engineering(),root=await mkdtemp(path.join(os.tmpdir(),'pamyat-adapter-test-'));
 try{await writeVault(root,data.notes);assert.equal((await readdir(root,{recursive:true})).filter(p=>p.endsWith('.md')).length,data.notes.length);for(const name of ['pamyat','upstream','sqlite-fts5','strata-bm25-component']){
  const a=await createAdapter(name,data.notes,data.projects,root);try{const r=await a.search({query:'SIG409 credential cache',project:'aurora'});assert.ok(r.hits.some(h=>h.path==='Aurora Lantern/Incident.md'));if(name!=='pamyat')assert.ok(r.hits.every(h=>data.notes.find(n=>n.path===h.path).project==='aurora'));}finally{a.close();}
 }}finally{await rm(root,{recursive:true,force:true});}
});
test('context inventory arithmetic is explicit and response-only estimates are not mislabeled',async()=>{
 const c=JSON.parse(await readFile(dir+'results-context.json','utf8'));for(const r of Object.values(c.scenarios)){
  assert.equal(r.measurableChars,r.baseAndDiscoveryChars+r.loadedSkillChars+r.loadedReferenceChars+r.usedSchemaChars+r.responseChars);
  assert.equal(r.estimatedTokensCharsDiv4,Math.ceil(r.measurableChars/4));}
 assert.ok(c.scenarios['project-recall'].estimatedTokensCharsDiv4>417);assert.equal(c.scenarios['coding-with-no-memory-call'].responseChars,0);
});
