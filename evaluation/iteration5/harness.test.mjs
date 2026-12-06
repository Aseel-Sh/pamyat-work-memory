import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import {createProfessionalFixture} from '../../dist/evaluation/professional-fixture.js';
const read=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
test('fictional source fixture is reproducible and expected inventories retain deliberate distinctions',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'pamyat-evaluation5-'));
 try{const notes=await createProfessionalFixture(tmp),raw=JSON.stringify(notes),expected=await read('expected.json');
  assert.equal(createHash('sha256').update(raw).digest('hex'),(await readFile(new URL('fixture.sha256',import.meta.url),'utf8')).trim());
  assert.equal(expected.october.identities.length,7);assert.equal(expected.october.statuses.diagnostics,'ongoing');assert.equal(expected.october.individualIdentities.includes('shared-rollout'),false);
 }finally{await rm(tmp,{recursive:true,force:true});}
});
test('SDK accuracy assertions report deterministic inventories rather than generated report correctness',async()=>{
 const report=await read('results.json');for(const key of ['identityCounting','cutoffStatuses','individualFiltering','goalAssociation'])assert.equal(report.accuracy[key].correct,report.accuracy[key].expected);
 assert.equal(report.accuracy.mirrorSourceCitations.returned,report.accuracy.mirrorSourceCitations.expected);assert.ok(report.accuracy.missingEvidenceDisclosure);assert.match(report.accuracy.scope,/not semantic truth/);
});
test('context inventory includes definitions, responses and separate operator templates with correct arithmetic',async()=>{
 const r=await read('results.json');for(const s of Object.values(r.scenarios)){
  assert.equal(s.measurableChars,s.baseAndDiscoveryChars+s.loadedSkillChars+s.loadedReferenceChars+s.usedSchemaChars+s.serializedResponseChars);
  assert.equal(s.withOperatorEstimatedTokens,Math.ceil((s.measurableChars+r.operatorChars)/4));
 }
 assert.equal(r.scenarios['activated-coding'].mcpCalls,0);assert.equal(r.scenarios['large-monthly-report'].inventoryIdentities,77);assert.ok(r.scenarios['large-monthly-report'].paginationRequests>1);
});
