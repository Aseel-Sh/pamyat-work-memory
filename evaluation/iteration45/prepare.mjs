// Public source acquisition is an explicit separate step. Never installs packages/hooks.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import { dir, sha, freeze } from './dataset.mjs';
const root=path.resolve(dir,'../..'), cache=path.join(root,'.benchmark-cache');
const refs={
  'basic-memory':['basic-full','basicmachines-co/basic-memory','3a7b15366e66a7ded73f0705b28b17293a3ae65a','AGPL-3.0-or-later'],
  strata:['strata-full','kytheros/strata','55e60bbf1c67821dd4f867d92d38abaec589fe9d','Apache-2.0'],
  upstream:['upstream','psy-op/Pamyat','21b5b43bf6a5b72d3d1cc159086094dde257177b','Apache-2.0'],
  'claude-mem':['claude-mem','thedotmack/claude-mem','b1887292f0eb8026d74f7c23f32c1ca879291e70','Apache-2.0'],
  mem0:['mem0','mem0ai/mem0','cae3d8cda89437863e047a311688d7f44cceef60','Apache-2.0'],
  mempalace:['mempalace','mempalace/mempalace','b55134ee619b8b6bc8330183f88cc99112745a89','MIT'],
  longmemeval:['longmemeval','xiaowu0162/LongMemEval','9e0b455f4ef0e2ab8f2e582289761153549043fc','MIT'],
  locomo:['locomo','snap-research/LoCoMo','3eb6f2c585f5e1699204e3c3bdf7adc5c28cb376','CC-BY-NC-4.0'],
};
await freeze();
const pins={};
for(const [name,[folder,repo,commit,license]] of Object.entries(refs)) {
  const actual=execFileSync('git',['-C',path.join(cache,folder),'rev-parse','HEAD'],{encoding:'utf8'}).trim();
  if(actual!==commit)throw Error(`Version drift: ${name}`);
  pins[name]={repository:`https://github.com/${repo}`,commit,license};
}
const out=path.join(cache,'components'); await mkdir(out,{recursive:true});
const sources=[['upstream','src/search.ts','upstream.mjs'],['strata','src/config.ts','config.js'],['strata','src/indexing/bm25.ts','indexing/bm25.js'],['strata','src/indexing/tokenizer.ts','indexing/tokenizer.js'],['strata','src/utils/stemmer.ts','utils/stemmer.js']];
for(const [name,source,dest] of sources){
  const [folder,,commit]=refs[name];
  const raw=execFileSync('git',['-C',path.join(cache,folder),'show',`${commit}:${source}`],{encoding:'utf8',maxBuffer:4e6});
  pins[name].components??={}; pins[name].components[source]=sha(raw);
  const target=path.join(out,dest);await mkdir(path.dirname(target),{recursive:true});
  await writeFile(target,ts.transpileModule(raw,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText);
}
await writeFile(path.join(out,'package.json'),' {"type":"module"}\n');
const publicFile=path.join(cache,'longmemeval_s_cleaned.json');
const publicHash=sha(await readFile(publicFile));
if(publicHash!=='d6f21ea9d60a0d56f34a05b609c79c88a451d2ae03597821ea3d5a9678c3a442')throw Error('Public dataset hash mismatch');
pins.publicDataset={repository:'https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned',revision:'98d7416c24c778c2fee6e6f3006e7a073259d48f',file:'longmemeval_s_cleaned.json',sha256:publicHash};
await writeFile(dir+'versions.json',JSON.stringify(pins,null,2)+'\n');
console.log('Pinned components transpiled. No competitor application, hook, watcher or installer started.');
