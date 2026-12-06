// Build only pinned historical source into ignored storage; no checkout rewrite/network/lifecycle scripts.
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile,access} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),destination=path.join(root,'.benchmark-cache/iteration46-baseline');
try{await access(path.join(destination,'dist/retrieval.js'));console.log('Existing pre-change baseline retained.');process.exit(0);}catch{}
const run=(command,args,options={})=>{const r=spawnSync(command,args,{encoding:'utf8',...options});if(r.status!==0)throw Error(r.stderr||'Baseline preparation failed.');return r.stdout;};
let commit='aeb9a28bbc277da173c7247c9171f31d7eea4c4c';
if(spawnSync('git',['cat-file','-e',commit+'^{commit}']).status!==0)commit='eaf61b7a625419ead53eebdc543ede18f59bba76';
const files=run('git',['ls-tree','-r','--name-only',commit]).trim().split('\n').filter(f=>f.startsWith('src/')||['tsconfig.json','package.json'].includes(f));
for(const file of files){const target=path.resolve(destination,file);if(!target.startsWith(destination+path.sep))throw Error('Unsafe historical path.');await mkdir(path.dirname(target),{recursive:true});await writeFile(target,run('git',['show',commit+':'+file]));}
run(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--project',path.join(destination,'tsconfig.json')],{cwd:destination});
await writeFile(path.join(destination,'baseline-commit.txt'),commit+'\n');console.log('Historical baseline built in ignored storage.');
