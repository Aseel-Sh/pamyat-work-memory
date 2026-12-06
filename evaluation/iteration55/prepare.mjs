// Pinned local baseline, ignored destination, no branch rewrite/network/lifecycle hooks.
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd(),out=path.join(root,'.benchmark-cache/iteration55-baseline'),commit='9ad213bb0891112a0786ddcf647b39380ccc93e9';
const git=(...args)=>execFileSync('git',args);
for(const name of git('ls-tree','-r','--name-only',commit).toString().trim().split('\n').filter(n=>n.startsWith('src/')||n.startsWith('integrations/')||['tsconfig.json','package.json'].includes(n))){
 const target=path.resolve(out,name);if(!target.startsWith(out+path.sep))throw Error('Unsafe historical path');
 await mkdir(path.dirname(target),{recursive:true});await writeFile(target,git('show',commit+':'+name));
}
execFileSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--project',path.join(out,'tsconfig.json')]);
