import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { createAdapter, writeVault, bounded, dataset } from './adapters.mjs';
import { dir, sha } from './dataset.mjs';
import { aggregate, mean, quantile, score } from './metrics.mjs';
const data=await dataset(),lock=JSON.parse(await readFile(dir+'freeze.json','utf8'));
if(sha(await readFile(dir+'engineering.json'))!==lock.sha256)throw Error('Frozen dataset integrity failed');
const names=['pamyat','upstream','sqlite-fts5','strata-bm25-component'];
export async function evaluate(data,label,adapterNames=names){
  const root=await mkdtemp(path.join(os.tmpdir(),'pamyat-competitive-')); const reports={}, traces=[];
  try{
    // Quality: exactly the same sources for every adapter. Scale fillers belong only in resources.mjs.
    await writeVault(root,data.notes,data.notes.length);
    for(const name of adapterNames){
      const start=performance.now(),adapter=await createAdapter(name,data.notes,data.projects??[],root); const constructionMs=performance.now()-start;
      try{
        const rows=[];
        for(const q of data.questions){
          const t=performance.now();const ranked=await adapter.search(q);const latencyMs=performance.now()-t;
          const compact=name.startsWith('pamyat')?await adapter.search(q,6500):null;
          const evidence=compact?compact.hits:bounded(ranked.hits,data.notes,q.query);
          const nativeChars=compact?.chars??JSON.stringify(evidence).length;
          const metrics=score(q,ranked.hits.map(h=>h.path),evidence);
          rows.push({q,...metrics,latencyMs,nativeChars});
          traces.push({adapter:name,id:q.id,category:q.category,split:q.split??'external',returned:ranked.hits.map(h=>h.path),budgetPaths:evidence.map(h=>h.path),metrics,responseChars:nativeChars,latencyMs});
        }
        const groups=key=>Object.fromEntries([...new Set(rows.map(r=>r.q[key]))].map(v=>[v,aggregate(rows.filter(r=>r.q[key]===v).map(r=>{const{q,latencyMs,nativeChars,...s}=r;return s;}))]));
        reports[name]={constructionMs,overall:aggregate(rows.map(r=>{const{q,latencyMs,nativeChars,...s}=r;return s;})),bySplit:groups('split'),byCategory:groups('category'),responseCharsMean:mean(rows.map(r=>r.nativeChars)),estimatedResponseTokensCharsDiv4:Math.ceil(mean(rows.map(r=>r.nativeChars))/4),queryMedianMs:quantile(rows.map(r=>r.latencyMs),.5),queryP95Ms:quantile(rows.map(r=>r.latencyMs),.95)};
      }finally{adapter.close();}
    }
    return {label,host:{node:process.version,platform:process.platform},questions:data.questions.length,notes:data.notes.length,budget:6500,method:'Raw natural-language document rank up to 20; 6500-character evidence pass. All adapters enforce supplied canonical project filters; only Pamyat has native alias inference/explicit conflict grouping. No answer synthesis or extraction.',reports,traces};
  }finally{await rm(root,{recursive:true,force:true});}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const report=await evaluate(data,'fictional-engineering');
  await writeFile(dir+'results-engineering.json',JSON.stringify(report)+'\n');
  console.log(JSON.stringify(Object.fromEntries(Object.entries(report.reports).map(([n,r])=>[n,r.overall])),null,2));
}
