// Preserve the original 21-question technical retrieval regression without rerunning competitors.
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {createFixture,evaluation,projects,quality} from '../../dist/evaluation/fixture.js';
import {Vault} from '../../dist/vault.js';
import {retrieve} from '../../dist/retrieval.js';
const root=await mkdtemp(path.join(os.tmpdir(),'pamyat-technical5-'));
try{
 await createFixture(root,100);const vault=await Vault.open(root,{readOnly:true,projects,excludeFolders:['Personal']}),paths=[];
 for(const question of evaluation)paths.push((await retrieve(vault,{...question,limit:5})).results.map(p=>p.relPath));
 const metrics=quality(paths);assert.equal(metrics.recallAt5,1);assert.equal(metrics.mrrAt5,1);assert.equal(metrics.insufficientEvidenceAccuracy,1);
 await writeFile('evaluation/iteration5/retrieval-regression.json',JSON.stringify({metrics,paths},null,2)+'\n');console.log(JSON.stringify(metrics));
}finally{await rm(root,{recursive:true,force:true});}
