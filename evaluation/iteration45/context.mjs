// Measurable strings only; actual Claude rendering, deferral, tokenization and billing are unknown.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { workflowFixture } from '../../dist/evaluation/workflow-fixture.js';
import { dir } from './dataset.mjs';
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
   'project-recall':{skills:['recall'],refs:['retrieval.md'],tools:['search'],responses:1665},
   'troubleshooting-recall':{skills:['troubleshooting'],refs:['retrieval.md'],tools:['search','read'],responses:2842},
   'new-fact-capture':{skills:['learn'],refs:Object.keys(references),tools:['search','capture','apply'],responses:2805},
   'existing-note-update':{skills:['update-notes'],refs:Object.keys(references),tools:['search','read','capture','apply'],responses:4163},
   'organized-meeting':{skills:['update-notes'],refs:Object.keys(references),tools:['search','read','capture','apply'],responses:8240},
   'wrap-up-upper-loaded-workflows':{skills:Object.keys(skills),refs:Object.keys(references),tools:['search','read','capture','apply'],responses:8916},
 };
 const rows=Object.fromEntries(Object.entries(scenarios).map(([name,s])=>{
   const loadedSkillChars=s.skills.reduce((a,k)=>a+skills[k],0),loadedReferenceChars=s.refs.reduce((a,k)=>a+references[k],0),usedSchemaChars=s.tools.reduce((a,k)=>a+toolSchemas[k],0);
   const measurableChars=instructions+loadedSkillChars+loadedReferenceChars+usedSchemaChars+s.responses;
   return [name,{baseAndDiscoveryChars:instructions,loadedSkillChars,loadedReferenceChars,usedSchemaChars,responseChars:s.responses,measurableChars,estimatedTokensCharsDiv4:Math.ceil(measurableChars/4)}];
 }));
 const db=new DatabaseSync(':memory:'); const sqliteVersion=db.prepare('SELECT sqlite_version() AS version').get().version;db.close();
 await writeFile(dir+'results-context.json',JSON.stringify({method:'Observable string inventory, not total Claude tokens or billing. Common base includes full server instructions and six skill descriptions. Scenario totals add full selected skill files, references, JSON schemas and prior measured responses. Client formatting, tool-name listing, operator-path template, normal prompts/history, reasoning, synthesis, tool requests, repeated-turn/cache effects excluded.',node:process.version,sqliteVersion,basePromptChars:base.length,serverInstructionChars:serverInstructions.length,skillDescriptionChars:descriptions.join('\n').length,allSchemasChars:JSON.stringify(tools).length,toolSchemas,skills,references,allCaptureReferenceChars:captureRefs,scenarios:rows},null,2)+'\n');
 console.log(JSON.stringify(rows,null,2));
}finally{await f.close();}
