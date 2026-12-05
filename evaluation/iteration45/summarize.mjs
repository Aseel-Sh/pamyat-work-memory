import { readFile, writeFile } from 'node:fs/promises';
import { dir, sha } from './dataset.mjs';
import { aggregate } from './metrics.mjs';
const load=async f=>JSON.parse(await readFile(dir+f,'utf8'));
const e=await load('results-engineering.json'),u=await load('results-unscoped.json'),p=await load('results-public.json'),data=await load('engineering.json');
const professional=new Set(['accomplishment','learning','blocked','attribution','goal','double-counting']);
const summary={
 questions:194,development:40,heldOut:154,positive:180,negative:14,
 scopedHeldOut:Object.fromEntries(Object.entries(e.reports).map(([name,r])=>[name,r.bySplit['held-out']])),
 rawTextHeldOut:Object.fromEntries(Object.entries(u.reports).map(([name,r])=>[name,r.bySplit['held-out']])),
 professionalHeldOut:Object.fromEntries(Object.keys(e.reports).map(n=>[n,aggregate(e.traces.filter(x=>x.adapter===n&&x.split==='held-out'&&professional.has(x.category)).map(x=>x.metrics))])),
 public:Object.fromEntries(Object.keys(e.reports).map(n=>[n,aggregate(p.results.flatMap(r=>r.traces.filter(x=>x.adapter===n).map(x=>x.metrics)))])),
 failures:e.traces.filter(x=>x.adapter==='pamyat'&&(x.metrics.recall5===0||x.metrics.negativeCorrect===0)).slice(0,12).map(x=>({id:x.id,query:data.questions.find(q=>q.id===x.id).query,relevant:data.questions.find(q=>q.id===x.id).relevant.map(r=>r.path),returned:x.returned,metrics:x.metrics})),
 nativeScopeSpill:e.traces.filter(x=>x.adapter==='pamyat').flatMap(x=>{const q=data.questions.find(q=>q.id===x.id),wanted=q.project?[q.project]:q.projects;return wanted?x.returned.filter(p=>!wanted.includes(data.notes.find(n=>n.path===p)?.project)).map(path=>({id:x.id,path})):[];}),
 sourceHashes:Object.fromEntries(await Promise.all(['adapters.mjs','run.mjs','metrics.mjs','public.mjs','resources.mjs','context.mjs'].map(async f=>[f,sha(await readFile(dir+f))]))),
};
await writeFile(dir+'summary.json',JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({professionalHeldOut:summary.professionalHeldOut,scopeSpillCount:summary.nativeScopeSpill.length},null,2));
