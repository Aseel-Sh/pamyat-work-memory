import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createFixture,evaluation,projects,quality} from '../../dist/evaluation/fixture.js';
import {Vault} from '../../dist/vault.js';
import {retrieve} from '../../dist/retrieval.js';
import {Vault as OldVault} from '../../.benchmark-cache/iteration46-baseline/dist/vault.js';
import {retrieve as oldRetrieve} from '../../.benchmark-cache/iteration46-baseline/dist/retrieval.js';
const root=await mkdtemp(path.join(os.tmpdir(),'pamyat-regression21-'));
try{
 await createFixture(root,100);const options={readOnly:true,excludeFolders:['Personal'],projects},result={};
 for(const [name,Type,search] of [['before',OldVault,oldRetrieve],['after',Vault,retrieve]]){
  const vault=await Type.open(root,options),paths=[];for(const q of evaluation)paths.push((await search(vault,{...q,limit:5})).results.map(p=>p.relPath));result[name]={quality:quality(paths),paths};
 }
 await writeFile('evaluation/iteration46/regression21-results.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(Object.fromEntries(Object.entries(result).map(([k,v])=>[k,v.quality]))));
}finally{await rm(root,{recursive:true,force:true});}
