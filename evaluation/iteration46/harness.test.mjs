import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const read=async name=>JSON.parse(await readFile(new URL(name,import.meta.url),'utf8'));
test('fresh judgments retain their pre-implementation hash and valid alternative source groups',async()=>{
 const raw=await readFile(new URL('fresh.json',import.meta.url),'utf8'),data=JSON.parse(raw);
 assert.equal(createHash('sha256').update(raw).digest('hex'),(await readFile(new URL('fresh.sha256',import.meta.url),'utf8')).trim());
 assert.equal(data.questions.length,36);const paths=new Set(data.notes.map(n=>n.path));
 for(const q of data.questions)for(const group of q.groups){assert.ok(group.length);assert.ok(group.every(p=>paths.has(p)));}
 assert.ok(data.questions.some(q=>q.groups.some(g=>g.length>1)));
});
test('context estimates retain the same explicit arithmetic and separately report operator templates',async()=>{
 const report=await read('context-results.json');for(const [key,row] of Object.entries(report.scenarios)){
  assert.equal(row.measurableChars,row.baseAndDiscoveryChars+row.loadedSkillChars+row.loadedReferenceChars+row.usedSchemaChars+row.responseChars);
  assert.equal(row.estimatedTokensCharsDiv4,Math.ceil(row.measurableChars/4));
  assert.equal(report.scenariosWithOperatorTemplate[key],Math.ceil((row.measurableChars+report.generatedOperatorTemplateChars)/4));
 }
});
test('comparison includes old and new implementations and component-only lexical baselines',async()=>{
 const report=await read('retrieval-results.json');for(const set of Object.values(report.results)){
  assert.deepEqual(Object.keys(set.summary),['before','after','sqlite-fts5','strata-bm25-component']);
  assert.equal(set.traces.length,set.questions*4);
 }
});
test('queue reduces commands while preserving individual confirmations for every note',async()=>{
 const report=await read('friction-results.json');for(const r of report.rows){assert.equal(r.after.terminalCommands,1);assert.equal(r.after.typedConfirmations,r.notes);assert.equal(r.mcpCalls,r.notes*3);}
});
