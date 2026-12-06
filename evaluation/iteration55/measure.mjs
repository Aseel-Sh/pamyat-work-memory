// Executed fictional SDK traces, not Claude-generated prose or billing measurements.
import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const before=process.argv.includes('--before');
const prefix=before?'../../.benchmark-cache/iteration55-baseline/dist/':'../../dist/';
const {workflowFixture}=await import(prefix+'evaluation/workflow-fixture.js');
const {evaluateWorkflows}=await import(prefix+'evaluation/workflows.js');
import {expandProfessionalPage} from '../../dist/compact.js';
import {execFileSync} from 'node:child_process';
import {createProfessionalFixture} from '../../dist/evaluation/professional-fixture.js';
import {installProfile} from '../../dist/work-profile.js';
const directory='evaluation/iteration55/',integration='integrations/claude/';
const expected=JSON.parse(await readFile('evaluation/iteration5/expected.json','utf8'));
const october={action:'report',from:'2026-10-01',to:'2026-10-31'};
async function fixture(extra=0,readOnly=true){const f=await workflowFixture(readOnly);await createProfessionalFixture(f.vaultRoot,extra);return f;}
async function pages(f,query){const items=[];let cursor,requests=0,snapshot,first;do{let r=await f.call('professional',{request:{...query,...(before?{}:{format:'compact'}),cursor,limit:10,maxContextChars:6500}});if(!before)r=expandProfessionalPage(r,first);assert.equal(r.status,'ok',JSON.stringify(r));snapshot??=r.snapshot;assert.equal(r.snapshot,snapshot);first??=r;items.push(...r.items);cursor=r.nextCursor??undefined;requests++;assert.equal(r.pageComplete,!cursor);}while(cursor);return {...first,items,requests};}
const check=await fixture();let accuracy;
try{
 const monthly=await pages(check,october),individual=await pages(check,{...october,individualOnly:true}),goal=await pages(check,{...october,goal:'reliability'}),sources=await pages(check,{action:'evidence',reference:'retry-fix',to:october.to});
 assert.deepEqual(monthly.items.map(i=>i.id),expected.october.identities);
 assert.deepEqual(Object.fromEntries(monthly.items.map(i=>[i.id,i.asOf.status])),expected.october.statuses);
 assert.deepEqual(individual.items.map(i=>i.id),expected.october.individualIdentities);
 assert.deepEqual(goal.items.map(i=>i.id),expected.october.reliabilityIdentities);
 assert.equal(sources.items.length,expected.october.retrySourceCitations);assert.equal(new Set(sources.items.map(i=>i.path)).size,2);
 assert.equal(monthly.completeness.legacyContributionCount,expected.october.legacyContributions);assert.equal(monthly.completeness.legacyGoalCount,expected.october.legacyGoals);assert.equal(monthly.completeness.unknownDateCount,expected.october.unknownDates);assert.equal(monthly.completeness.unresolvedGoalCount,expected.october.unresolvedGoalReferences);
 assert.ok(monthly.items.find(i=>i.id==='lease-learning').warnings.some(w=>w.includes('missing_evidence')));
 accuracy={identityCounting:{correct:7,expected:7},cutoffStatuses:{correct:7,expected:7},individualFiltering:{correct:5,expected:5},goalAssociation:{correct:3,expected:3},mirrorSourceCitations:{returned:4,expected:4},legacyAndUnknownDisclosure:true,missingEvidenceDisclosure:true,scope:'Deterministic inventory assertions, not semantic truth or generated report quality.'};
}finally{await check.close();}
const runs=[];
for(const name of ['activated-coding','project-recall','routine-work-log','routine-work-log-model-inspection','goal-update','weekly-report','monthly-report','performance-review','large-monthly-report','larger-monthly-report']){
 const writing=['routine-work-log','routine-work-log-model-inspection','goal-update'].includes(name),f=await fixture(name==='large-monthly-report'?70:name==='larger-monthly-report'?300:0,!writing),started=performance.now();
 let pagination=0,items=0,confirmations=0;
 try{
  if(name==='project-recall')assert.equal((await f.search('ALN gateway overview')).status,'ok');
  if(name.startsWith('routine-work-log')){
   await f.call('professional',{request:{action:'resolve',reference:'FICTION-99'}});
   const p=await f.call('capture',{request:{title:'Fictional boundary-case learning',content:'Fictional Noor investigated a distinct local boundary case; production outcome unknown.',category:'work_log',projects:['ALN'],evidence:'user_reported',source:{type:'current_conversation'},operation:'create',decisionReason:'A separate explicitly identified task was compared with existing contribution and architecture records.',contribution:{id:'boundary-case-learning',eventId:'first',taskReference:'FICTION-99',date:'2026-10-20',attribution:'individual',actor:'Fictional Noor',status:'ongoing',workType:'learning',skills:['Boundary-case analysis']}}});
   if(!before&&name==='routine-work-log-model-inspection')await f.call('review',{id:p.id});
   await f.approve(p);confirmations++;assert.equal((await f.apply(p)).status,'applied');
  }
  if(name==='goal-update'){
   await f.call('professional',{request:{action:'resolve',kind:'goal',reference:'Improve validation evidence'}});
   const data=await pages(f,{action:'goals',goal:'reliability',to:'2026-10-31'});pagination+=data.requests;
   const current=data.items[0],g=current.declarations[0],source=current.sources[0];
   const p=await f.call('capture',{request:{title:'Fictional goal pause',content:'The fictional user explicitly paused this agreed goal; existing criteria remain unchanged.',category:'professional',projects:['ALN'],evidence:'user_reported',source:{type:'user_explanation'},operation:'append_section',target:{path:source.path,revision:source.revision},goal:{...g,eventId:'pause-evaluation',date:'2026-11-02',status:'paused',updateOf:'revise'}}});
   await f.approve(p);confirmations++;assert.equal((await f.apply(p)).status,'applied');
  }
  if(name.endsWith('report')||name==='performance-review'){
   const query=name==='weekly-report'?{action:'report',period:'weekly',anchor:'2026-10-14'}:name==='performance-review'?{action:'report',from:'2026-09-01',to:'2026-11-30'}:october;
   const result=await pages(f,query);pagination+=result.requests;items=result.items.length;
   if(name==='large-monthly-report')assert.equal(items,expected.largeOctoberIdentities);
   if(!['large-monthly-report','larger-monthly-report'].includes(name)){const goals=await pages(f,{action:'goals',to:result.range.to});pagination+=goals.requests;}
   if(name==='performance-review'){
    const evidence=await pages(f,{action:'evidence',reference:'retry-fix',to:result.range.to});pagination+=evidence.requests;
    const source=evidence.items.find(i=>i.eventId==='tested');
    await f.call('read',{passage:{path:source.path,startLine:source.line,endLine:source.endLine,revision:source.revision,maxChars:1800,contextLines:0}});
   }
  }
  runs.push({name,mcpCalls:f.calls.length,tools:f.calls.map(c=>c.tool),serializedResponseChars:f.calls.reduce((n,c)=>n+c.responseChars,0),argumentChars:f.calls.reduce((n,c)=>n+c.argumentChars,0),paginationRequests:pagination,inventoryIdentities:items,simulatedLocalConfirmations:confirmations,elapsedMs:performance.now()-started});
 }finally{await f.close();}
}
const technical=await evaluateWorkflows();for(const r of technical.reports.filter(r=>r.name!=='simple-project-recall'))runs.push({name:r.name,mcpCalls:r.mcpCalls,tools:r.tools,serializedResponseChars:r.serializedResponseChars,argumentChars:r.argumentChars,paginationRequests:0,inventoryIdentities:0,simulatedLocalConfirmations:r.simulatedLocalConfirmations});
const f=await fixture();
try{
 const read=async name=>before?execFileSync('git',['show','9ad213b:'+integration+name],{encoding:'utf8',stdio:['ignore','pipe','ignore']}):readFile(integration+name,'utf8');
 const tools=(await f.client.listTools()).tools,base=await read('work-memory.md'),instructions=f.client.getInstructions()??'',skills={},references={},descriptions=[];
 for(const name of await readdir(integration+'plugin/skills')){const raw=await read('plugin/skills/'+name+'/SKILL.md');skills[name]=raw.length;descriptions.push(name+': '+raw.match(/^description: (.*)$/m)[1]);}
 for(const name of await readdir(integration+'plugin/references')){try{references[name]=(await read('plugin/references/'+name)).length;}catch{}};
 const definitions=Object.fromEntries(tools.map(t=>[t.name,JSON.stringify(t).length]));
 const tmp=await mkdtemp(path.join(os.tmpdir(),'pamyat-context5-'));let operatorChars;
 try{await installProfile(path.join(tmp,'profile'),f.config);operatorChars=before?810:0;}finally{await rm(tmp,{recursive:true,force:true});}
 const discovery=base.length+instructions.length+descriptions.join('\n').length;
 const scenarios={};
 for(const run of runs){const workflow=run.name==='previous-troubleshooting-recall'?'troubleshooting':run.name==='new-project-fact'?'learn':run.name==='existing-note-update'||run.name==='organized-meeting'?'update-notes':run.name==='session-wrap-up'?'wrap-up':run.name==='project-recall'?'recall':run.name.startsWith('routine-work-log')?'work-log':run.name==='goal-update'?'goals':run.name==='performance-review'?'performance-review':run.name.endsWith('report')?'progress':null;
  const refs=!workflow?[]:['recall','troubleshooting'].includes(workflow)?['retrieval.md']:workflow==='work-log'?['capture.md','schema.md','review.md']:workflow==='goals'?['professional.md','capture.md','schema.md','review.md',...(before?[]:['goals.md'])]:['learn','update-notes','wrap-up'].includes(workflow)?['capture.md','schema.md','review.md','retrieval.md']:['professional.md'];
  if(!before&&['work-log','wrap-up'].includes(workflow))refs.push('contribution.md');
  const loadedSkillChars=workflow==='wrap-up'?skills['wrap-up']+skills['work-log']+skills['update-notes']:workflow?skills[workflow]:0,loadedReferenceChars=refs.reduce((n,r)=>n+references[r],0),usedSchemaChars=[...new Set(run.tools)].reduce((n,t)=>n+definitions[t],0);
  const requestChars=run.argumentChars+run.tools.reduce((n,tool)=>n+JSON.stringify({jsonrpc:'2.0',id:0,method:'tools/call',params:{name:tool,arguments:{}}}).length-2,0);
  const measurableChars=requestChars+discovery+loadedSkillChars+loadedReferenceChars+usedSchemaChars+run.serializedResponseChars;
  scenarios[run.name]={...run,requestChars,baseAndDiscoveryChars:discovery,loadedSkillChars,loadedReferenceChars,usedSchemaChars,measurableChars,estimatedTokensCharsDiv4:Math.ceil(measurableChars/4),withOperatorEstimatedTokens:Math.ceil((measurableChars+operatorChars)/4)};
 }
 const report={method:'Same observable UTF-16 chars/4 inventory as 4.6: base/server guidance, skill descriptions, selected full skills/references, used JSON tool definitions and serialized SDK responses. Operator templates separate. Canonical JSON-RPC tool requests including arguments are included; prompts/history, reasoning, synthesis, cache/client rendering and actual billing excluded. Request ids normalized to 0; baseline operator template normalized to the original 810-character fixture. Complete fictional inventories and test-only trusted local confirmation; no Claude model ran.',node:process.version,accuracy,basePromptChars:base.length,serverInstructionChars:instructions.length,descriptionChars:descriptions.join('\n').length,operatorChars,allDefinitionsChars:JSON.stringify(tools).length,idleEagerDefinitionEstimatedTokens:Math.ceil((discovery+operatorChars+JSON.stringify(tools).length)/4),skills,references,definitions,scenarios};
 await writeFile(directory+(before?'before':'after')+'.json',JSON.stringify(report,null,2)+'\n');

 console.log(JSON.stringify({accuracy,scenarios:Object.fromEntries(Object.entries(scenarios).map(([k,v])=>[k,{calls:v.mcpCalls,pages:v.paginationRequests,responseChars:v.serializedResponseChars,tokens:v.withOperatorEstimatedTokens}]))},null,2));
}finally{await f.close();}
