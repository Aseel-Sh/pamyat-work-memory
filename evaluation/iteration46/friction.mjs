// Fictional operator simulation for counts, never a production approval command.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {workflowFixture} from '../../dist/evaluation/workflow-fixture.js';
import {reviewQueue} from '../../dist/capture-cli.js';
const rows=[];
for(const notes of [1,2,5]){
 const f=await workflowFixture();
 try{
  const proposals=[];
  for(let i=0;i<notes;i++){
   await f.search('ALN isolated contribution '+i);
   const p=await f.call('capture',{request:{title:'Fictional independent task '+i,content:'Fictional Dev inspected isolated component '+i+'; deployment outcome unknown.',category:'work_log',projects:['ALN'],evidence:'user_reported',source:{type:'current_conversation'},operation:'create',decisionReason:'A separately identified individual task, compared with the returned architecture notes.',contribution:{id:'friction-task-'+i,eventId:'first',attribution:'individual',status:'ongoing'}}});
   assert.equal(p.status,'proposed',JSON.stringify(p));proposals.push(p);
  }
  let confirmations=0;
  const outcomes=await reviewQueue(f.engine,proposals.map(p=>p.id),async preview=>{
   assert.equal(typeof preview.diff,'string');assert.ok(preview.path);confirmations++;return 'approve '+preview.fingerprint;
  });
  assert.ok(outcomes.every(o=>o.status==='reviewed'));
  for(const p of proposals)assert.equal((await f.apply(p)).status,'applied');
  rows.push({notes,before:{terminalCommands:notes,individualPrompts:notes,typedConfirmations:notes},after:{terminalCommands:1,individualPrompts:confirmations,typedConfirmations:confirmations},mcpCalls:f.calls.length,tools:f.calls.map(c=>c.tool),operatorChatRequests:2});
 }finally{await f.close();}
}
const report={method:'Executed fictional SDK proposal/apply and test-only trusted local queue confirmations. Counts exclude one-time setup/discovery and retries. Old commands derived from unchanged per-note CLI. Two operator chat requests mean request save then request apply, independent of note count. No timed human study or autonomous approval.',rows};
await writeFile('evaluation/iteration46/friction-results.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(rows));
