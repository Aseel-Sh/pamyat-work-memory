// Measurable strings only; actual Claude rendering, deferral, tokenization and billing are unknown.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { workflowFixture } from '../../dist/evaluation/workflow-fixture.js';
import { dir } from '../iteration45/dataset.mjs';
import { evaluateWorkflows } from '../../dist/evaluation/workflows.js';
import { installProfile } from '../../dist/work-profile.js';
import { mkdtemp,rm } from 'node:fs/promises';
import os from 'node:os';
const workflow=await evaluateWorkflows();
await writeFile('evaluation/iteration46/workflow-results.json',JSON.stringify(workflow,null,2)+'\n');
const response=i=>workflow.reports[i].serializedResponseChars;
const root=path.resolve(dir,'../..'), integration=path.join(root,'integrations/claude');
const f=await workflowFixture(true);
try{
 const tools=(await f.client.listTools()).tools, serverInstructions=f.client.getInstructions();
 const base=await readFile(path.join(integration,'work-memory.md'),'utf8');
 const skills={},references={},descriptions=[];
 for(const name of await readdir(path.join(integration,'plugin/skills'))){const text=await readFile(path.join(integration,'plugin/skills',name,'SKILL.md'),'utf8');skills[name]=text.length;descriptions.push(name+': '+text.match(/^description: (.*)$/m)[1]);}
 for(const file of await readdir(path.join(integration,'plugin/references')))references[file]=(await readFile(path.join(integration,'plugin/references',file),'utf8')).length;
 const toolSchemas=Object.fromEntries(tools.map(t=>[t.name,JSON.stringify(t).length]));
 const instructions=base.length+(serverInstructions??'').length+descriptions.join('\n').length;
 const captureRefs=Object.values(references).reduce((a,b)=>a+b,0);
 const scenarios={
   'coding-with-no-memory-call':{skills:[],refs:[],tools:[],responses:0},
   'project-recall':{skills:['recall'],refs:['retrieval.md'],tools:['search'],responses:response(0)},
   'troubleshooting-recall':{skills:['troubleshooting'],refs:['retrieval.md'],tools:['search','read'],responses:response(1)},
   'new-fact-capture':{skills:['learn'],refs:Object.keys(references),tools:['search','capture','apply'],responses:response(2)},
   'existing-note-update':{skills:['update-notes'],refs:Object.keys(references),tools:['search','read','capture','apply'],responses:response(3)},
   'organized-meeting':{skills:['update-notes'],refs:Object.keys(references),tools:['search','read','capture','apply'],responses:response(4)},
   'wrap-up-upper-loaded-workflows':{skills:Object.keys(skills),refs:Object.keys(references),tools:['search','read','capture','apply'],responses:response(5)},
 };
 const rows=Object.fromEntries(Object.entries(scenarios).map(([name,s])=>{
   const loadedSkillChars=s.skills.reduce((a,k)=>a+skills[k],0),loadedReferenceChars=s.refs.reduce((a,k)=>a+references[k],0),usedSchemaChars=s.tools.reduce((a,k)=>a+toolSchemas[k],0);
   const measurableChars=instructions+loadedSkillChars+loadedReferenceChars+usedSchemaChars+s.responses;
   return [name,{baseAndDiscoveryChars:instructions,loadedSkillChars,loadedReferenceChars,usedSchemaChars,responseChars:s.responses,measurableChars,estimatedTokensCharsDiv4:Math.ceil(measurableChars/4)}];
 }));
 const db=new DatabaseSync(':memory:'); const sqliteVersion=db.prepare('SELECT sqlite_version() AS version').get().version;db.close();
 await writeFile('evaluation/iteration46/context-results.json',JSON.stringify({method:'Observable string inventory, not total Claude tokens or billing. Common base includes full server instructions and six skill descriptions. Scenario totals add full selected skill files, references, JSON schemas and current measured SDK responses. Client formatting, tool-name listing, normal prompts/history, reasoning, synthesis, tool requests, repeated-turn/cache effects excluded.',node:process.version,sqliteVersion,basePromptChars:base.length,serverInstructionChars:serverInstructions.length,skillDescriptionChars:descriptions.join('\n').length,allSchemasChars:JSON.stringify(tools).length,toolSchemas,skills,references,allCaptureReferenceChars:captureRefs,scenarios:rows},null,2)+'\n');
 const profile=await mkdtemp(path.join(os.tmpdir(),'pamyat-context46-'));try{await installProfile(path.join(profile,'profile'),f.config);const session=await readFile(path.join(profile,'profile/session.md'),'utf8');const suffix=session.length-base.length;const filename='evaluation/iteration46/context-results.json',report=JSON.parse(await readFile(filename,'utf8'));report.generatedOperatorTemplateChars=suffix;report.operatorTemplateEstimatedTokensCharsDiv4=Math.ceil(suffix/4);report.scenariosWithOperatorTemplate=Object.fromEntries(Object.entries(rows).map(([k,v])=>[k,Math.ceil((v.measurableChars+suffix)/4)]));await writeFile(filename,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report.scenariosWithOperatorTemplate));}finally{await rm(profile,{recursive:true,force:true});}
}finally{await f.close();}
