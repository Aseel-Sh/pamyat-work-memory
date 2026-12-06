import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('before and after count requests, complete responses, loaded guidance and operator context',async()=>{
 for(const name of ['before','after']){const r=JSON.parse(await readFile(new URL(name+'.json',import.meta.url),'utf8'));for(const s of Object.values(r.scenarios)){
  assert.equal(s.measurableChars,s.requestChars+s.baseAndDiscoveryChars+s.loadedSkillChars+s.loadedReferenceChars+s.usedSchemaChars+s.serializedResponseChars);
  assert.equal(s.withOperatorEstimatedTokens,Math.ceil((s.measurableChars+r.operatorChars)/4));
 }
 assert.equal(r.scenarios['large-monthly-report'].inventoryIdentities,77);assert.equal(r.scenarios['larger-monthly-report'].inventoryIdentities,307);assert.equal(r.accuracy.identityCounting.correct,7);
 }
});
