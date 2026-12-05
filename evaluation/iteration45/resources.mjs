// Run each engine/size in a fresh child with matching fixture and 21 timed trials.
import { readFile, writeFile, mkdtemp, readdir, stat, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { createAdapter, dataset, writeVault } from './adapters.mjs';
import { dir } from './dataset.mjs';
import { quantile } from './metrics.mjs';
const [engine,sizeArg]=process.argv.slice(2);
if(!engine){
  const trials=[];for(const size of [100,1000,5000])for(const name of ['pamyat','upstream','sqlite-fts5','strata-bm25-component']){
    const child=spawnSync(process.execPath,['--expose-gc',fileURLToPath(import.meta.url),name,String(size)],{encoding:'utf8',maxBuffer:4e6});
    if(child.status!==0)throw Error(child.stderr+child.stdout);trials.push(JSON.parse(child.stdout));
  }
  await writeFile(dir+'results-resources.json',JSON.stringify({node:process.version,platform:process.platform,method:'Sequential fresh child per adapter/size; same 21 development queries, first query cold engine (OS cache not flushed); 20 subsequent warm trials. Process peak includes fixture creation; no service/idle poller.',trials},null,2)+'\n');
  console.log('Resource trials complete.');
}else{
  const size=Number(sizeArg),data=await dataset(),root=await mkdtemp(path.join(os.tmpdir(),'pamyat-resources-'));
  const walk=async dir=>{let total=0;for(const entry of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);total+=entry.isDirectory()?await walk(p):(await stat(p)).size;}return total;};
  try{
    const t=performance.now();await writeVault(root,data.notes,size); const fixtureMs=performance.now()-t;
    const notes=[...data.notes];for(const name of await readdir(root))if(name.startsWith('Filler-'))notes.push({path:name,content:await readFile(path.join(root,name),'utf8')});
    const sourceBytes=await walk(root);global.gc?.();const before=process.memoryUsage();
    const start=performance.now(),adapter=await createAdapter(engine,notes,data.projects,root,engine==='sqlite-fts5'?path.join(root,'index.sqlite'):':memory:'); const indexMs=performance.now()-start;
    const trials=[];const queries=data.questions.filter(q=>q.split==='development').slice(0,21);
    for(const q of queries){const now=performance.now();await adapter.search(q,6500);trials.push(performance.now()-now);}
    global.gc?.();const retained=process.memoryUsage(),diskBytes=await walk(root);adapter.close();
    console.log(JSON.stringify({engine,size,fixtureMs,indexMs,coldMs:trials[0],warmMedianMs:quantile(trials.slice(1),.5),warmP95Ms:quantile(trials.slice(1),.95),trials,sourceBytes,indexBytes:diskBytes-sourceBytes,peakRSSMiB:process.resourceUsage().maxRSS/1024,rssBeforeMiB:before.rss/1048576,retainedHeapMiB:retained.heapUsed/1048576,retainedRSSMiB:retained.rss/1048576,sqliteVersion:engine==='sqlite-fts5'?'Node bundled SQLite, see context report':null}));
  }finally{await rm(root,{recursive:true,force:true});}
}
