// Old held-out is diagnostic now. The fresh frozen alternative evidence sets are never tuned here.
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { Vault as OldVault } from '../../.benchmark-cache/iteration46-baseline/dist/vault.js';
import { retrieve as oldRetrieve } from '../../.benchmark-cache/iteration46-baseline/dist/retrieval.js';
import { Vault } from '../../dist/vault.js';
import { retrieve } from '../../dist/retrieval.js';
import { writeVault,createAdapter,bounded } from '../iteration45/adapters.mjs';
import { score,aggregate } from '../iteration45/metrics.mjs';
const root=path.resolve('evaluation/iteration46');
const old=JSON.parse(await readFile('evaluation/iteration45/engineering.json','utf8'));
const freshRaw=await readFile(path.join(root,'fresh.json'),'utf8');
if(createHash('sha256').update(freshRaw).digest('hex')!==(await readFile(path.join(root,'fresh.sha256'),'utf8')).trim())throw Error('Fresh judgments changed');
const fresh=JSON.parse(freshRaw),report={method:'Frozen 4.5 corpus is diagnostic, not unseen. Fresh set authored separately before code changes; alternative-source groups fixed. Same 6500-character evidence budget, no tuning from fresh results. No model answer evaluation.',results:{}};
for(const [label,data] of [['diagnostic45',old],['fresh46',fresh]]){
 const tmp=await mkdtemp(path.join(os.tmpdir(),'pamyat-compare46-'));
 try{
  await writeVault(tmp,data.notes);const traces=[],summary={};
  const options={workMode:true,readOnly:true,projects:data.projects,retrieval:{maxResults:20,maxContextChars:100000,maxExcerptChars:900,maxPassagesPerNote:2}};
  const previous=await OldVault.open(tmp,options),current=await Vault.open(tmp,options);
  for(const name of ['before','after','sqlite-fts5','strata-bm25-component']){
   const adapter=name==='before'||name==='after'?null:await createAdapter(name,data.notes,data.projects,tmp);
   const rows=[];let accurateLines=0,totalLines=0,scopeErrors=0,scopedHits=0,weakOnly=0;
   try{for(const q of data.questions){
    const args={query:q.query,project:q.project,projects:q.projects,limit:20,maxContextChars:100000};
    const ranked=name==='before'?await oldRetrieve(previous,args):name==='after'?await retrieve(current,args):null;
    const paths=ranked?ranked.results.map(h=>h.relPath):(await adapter.search(q)).hits.map(h=>h.path);
    const compact=name==='before'?await oldRetrieve(previous,{...args,maxContextChars:6500}):name==='after'?await retrieve(current,{...args,maxContextChars:6500}):null;
    const evidence=compact?compact.results.map(h=>({path:h.relPath,text:h.passages.map(p=>p.excerpt).join('\n')})):bounded(paths.map(path=>({path})),data.notes,q.query);
    let metrics;
    if(q.groups){const groups=q.groups,coverage=ps=>groups.filter(g=>g.some(p=>ps.includes(p))).length/Math.max(1,groups.length),first=paths.findIndex(p=>groups.some(g=>g.includes(p)));
      metrics=groups.length?{recall1:coverage(paths.slice(0,1)),recall5:coverage(paths.slice(0,5)),mrr:first<0?0:1/(first+1),budgetSourceRecall:coverage(evidence.map(e=>e.path)),allSources:coverage(evidence.map(e=>e.path))===1?1:0}:{negativeCorrect:paths.length?0:1};
    }else metrics=score(q,paths,evidence);
    if(compact?.status==='weak_candidates')weakOnly++;
    const requested=[q.project,...(q.projects??[])].filter(Boolean);if(requested.length)for(const p of paths){scopedHits++;if(!requested.includes(data.notes.find(n=>n.path===p)?.project))scopeErrors++;}
    if(ranked){for(const h of ranked.results){const note=data.notes.find(n=>n.path===h.relPath);
      for(const p of h.passages){totalLines++;const source=note.content.split(/\r?\n/).slice(p.startLine-1,p.endLine).join('\n');if(p.partialLine?source.startsWith(p.excerpt):source===p.excerpt)accurateLines++;}
    }}
    rows.push({category:q.category,...metrics});traces.push({adapter:name,id:q.id,status:compact?.status,paths,budgetPaths:evidence.map(e=>e.path),metrics});
   }}finally{adapter?.close();}
   summary[name]={overall:aggregate(rows.map(({category,...metrics})=>metrics)),categories:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>[c,aggregate(rows.filter(r=>r.category===c).map(({category,...m})=>m))])),scopeErrors,scopedHits,projectMembershipPrecision:scopedHits?1-scopeErrors/scopedHits:null,sourceLineAccuracy:totalLines?accurateLines/totalLines:null,weakOnly};
  }
  report.results[label]={notes:data.notes.length,questions:data.questions.length,summary,traces};
 }finally{await rm(tmp,{recursive:true,force:true});}
}
await writeFile(path.join(root,'retrieval-results.json'),JSON.stringify(report)+'\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(report.results).map(([k,r])=>[k,Object.fromEntries(Object.entries(r.summary).map(([n,s])=>[n,{...s.overall,scopeErrors:s.scopeErrors,scopedHits:s.scopedHits,projectMembershipPrecision:s.projectMembershipPrecision,sourceLineAccuracy:s.sourceLineAccuracy}]))])),null,2));
