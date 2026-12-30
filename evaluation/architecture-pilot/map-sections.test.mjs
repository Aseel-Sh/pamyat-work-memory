import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { suggestSections } from './map-sections.mjs';

test('path-free notes are proposed from changed identifiers; ambiguous or unsupported cases remain review-only', t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'mapping-pilot-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const scoped=path.join(root,'Birch Relay'), other=path.join(root,'Birch Relay Lab');
  fs.mkdirSync(scoped); fs.mkdirSync(other);
  fs.writeFileSync(path.join(scoped,'Operations.md'),'# Operations\n\n## Delivery\nDelivery attempts are capped and the timeout limits slow calls.\n\n## Security\nAuthentication certificates rotate monthly.\n');
  fs.writeFileSync(path.join(scoped,'Unrelated.md'),'# Unrelated\nThe timeout applies to the login form.\n');
  fs.writeFileSync(path.join(other,'Delivery.md'),'# Delivery\nDelivery attempts and timeout are different here.\n');
  const result=suggestSections(scoped,[{source:'src/policy.json',changedText:'- "deliveryAttempts": 3,\n+ "deliveryAttempts": 6,\n- "timeoutMs": 1400\n+ "timeoutMs": 2100'},{source:'src/unknown.json',changedText:'+ rollingWindowThreshold'}]);
  assert.equal(result.results[0].candidates[0].note,'Operations.md');
  assert.equal(result.results[0].candidates[0].heading,'Delivery');
  assert.equal(result.results[0].candidates.length,1);
  assert.equal(result.results[1].unresolved,true);
  assert.match(result.classification,/CANDIDATES_ONLY/);
  assert.match(fs.readFileSync(path.join(scoped,'Operations.md'),'utf8'),/Delivery attempts are capped/);
});

test('two plausible sections are surfaced rather than pretending the best rank is verified', t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'mapping-ambiguity-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'Current.md'),'# Current\nDelivery attempts and timeout govern production behavior.\n');
  fs.writeFileSync(path.join(root,'Historical.md'),'# Historical\nDelivery attempts and timeout were discussed in an old experiment.\n');
  const result=suggestSections(root,[{source:'src/policy.json',changedText:'deliveryAttempts timeoutMs'}]);
  assert.deepEqual(result.results[0].candidates.map(c=>c.note).sort(),['Current.md','Historical.md']);
  assert.match(result.classification,/verify/);
});
