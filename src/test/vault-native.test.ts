import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {Vault} from '../vault.js';
import {CaptureEngine} from '../capture.js';
import {revision,retrieve} from '../retrieval.js';
import {parsePage} from '../frontmatter.js';
import {loadConfig,workSessionInstructions} from '../config.js';
import {installProfile} from '../work-profile.js';

const styles=[
 {name:'plain',file:'notes/Gateway Notes.md',headings:['Amber Relay','Findings'],fragment:'- A violet cable was observed; its observation date is unknown.',next:'## Decisions'},
 {name:'properties',file:'Engineering/Gateway Overview.md',headings:['Amber Relay','Research','Checks'],fragment:'> [!note] Inspection\n> A violet cable was observed; its observation date is unknown.',next:'### Questions'},
 {name:'dated',file:'20 Permanent/20261208 Gateway.md',headings:['Amber Relay','Observations'],fragment:'3. A violet cable was observed; its observation date is unknown.',next:'## Links'},
];
for(const style of styles)test(`vault-native ${style.name} preserves existing conventions and creates user-shaped Markdown`,async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pamyat-native-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.cp(path.resolve('examples/vault-native',style.name),root,{recursive:true});
 const original=await fs.readFile(path.join(root,style.file),'utf8');
 const vault=await Vault.open(root,{workMode:true,readOnly:false,capture:{mode:'convenient'},projects:[{id:'relay',name:'Amber Relay',aliases:[],abbreviations:['AR'],relationships:[]}]});
 const engine=new CaptureEngine(vault),page=(await vault.load(style.file))!;
 const saved=await engine.capture({title:'Cable observation',content:style.fragment,category:'concept',format:'vault_native',operation:'append_section',projects:['AR'],evidence:'user_reported',target:{path:style.file,revision:revision(page),headings:style.headings}});
 assert.equal(saved.status,'applied',JSON.stringify(saved));
 const updated=await fs.readFile(path.join(root,style.file),'utf8');
 assert.ok(updated.includes(style.fragment));assert.ok(updated.indexOf(style.fragment)<updated.indexOf(style.next));
 assert.ok(updated.endsWith(original.slice(original.indexOf(style.next))));
 assert.deepEqual(parsePage(updated,'example').rawMetadata,parsePage(original,'example').rawMetadata);
 assert.ok(!updated.includes('*Evidence —'));assert.ok(updated.includes('<!-- pamyat:capture:'));
 const doc='---\naliases: [Envelope drill]\ntags: [howto/local]\ncustom-owner: Fictional Noor\n---\n# Envelope checks\n\n> [!warning] Scope\n> The isolated test does not establish deployment.\n\n| Step | Action |\n| --- | --- |\n| 1 | Inspect headers |';
 const created=await engine.capture({title:'Envelope checks',content:doc,category:'workflow',format:'vault_native',operation:'create',target:{path:'How To/Envelope Checks.md'},projects:['AR'],evidence:'user_reported'});
 assert.equal(created.status,'applied',JSON.stringify(created));
 const raw=await fs.readFile(path.join(root,String(created.path)),'utf8');
 assert.ok(raw.startsWith(doc.slice(0,doc.indexOf('# Envelope'))));assert.ok(raw.includes(doc.slice(doc.indexOf('# Envelope'))));
 assert.ok(raw.includes(`[[${style.file.replace(/\.md$/,'')}|Amber Relay]]`));
 assert.ok(!raw.includes('## Envelope checks'));assert.ok(!raw.includes('*Evidence —'));
 assert.equal(parsePage(raw,'example').rawMetadata?.['custom-owner'],'Fictional Noor');
 assert.ok(JSON.stringify(await retrieve(vault,{query:'violet cable'})).includes('user_reported'));
 assert.equal((await engine.capture({title:'Cable observation',content:style.fragment,category:'concept',format:'vault_native',operation:'append_section',projects:['AR'],evidence:'user_reported',target:{path:style.file,revision:revision((await vault.load(style.file))!),headings:style.headings}})).status,'duplicate');
});

test('private work-session guidance is opt-in, policy-aware and supports pause with validated relative references',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pamyat-session-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const file=path.join(root,'config.json');
 const vault=path.join(root,'vault');await fs.mkdir(vault);
 await fs.writeFile(file,JSON.stringify({vaultPath:vault,workSession:{maintenance:'proactive',conventions:['Context/Conventions.md'],templates:['Templates/Technical.md']}}));
 const cfg=await loadConfig(file);assert.equal(cfg.readOnly,true);
 assert.match(workSessionInstructions(cfg),/pause\/resume/);assert.match(workSessionInstructions(cfg),/model-interpreted/);assert.match(workSessionInstructions(cfg),/Context\/Conventions/);
 assert.equal(workSessionInstructions({}),'');
 const profile=path.join(root,'profile');await installProfile(profile,file);
 assert.match(await fs.readFile(path.join(profile,'session.md'),'utf8'),/maintenance default: proactive/);
 await fs.writeFile(file,JSON.stringify({vaultPath:root,workSession:{conventions:['../outside.md']}}));await assert.rejects(loadConfig(file));
});

test('purple-label additive capture ignores shared attribution wording and related context does not imply duplication',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'pamyat-purple-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const vault=await Vault.open(root,{workMode:true,readOnly:false,capture:{mode:'convenient'}}),engine=new CaptureEngine(vault);
 await fs.writeFile(path.join(root,'rehearsal.md'),'# Rehearsal\nThe user reports personally observing a rehearsal using paper checklists. The observation date was not provided.');
 const p=await engine.capture({title:'Testing cable labels',content:'The user reports personally observing purple labels distinguishing disposable testing cables from permanent equipment. The observation date was not provided.',category:'workflow',evidence:'user_reported',operation:'create'});
 assert.equal(p.status,'applied',JSON.stringify(p));
 await fs.writeFile(path.join(root,'other.md'),'# Equipment reference\nTesting cables connect sensors during dry runs.');
 const related=await engine.capture({title:'Cable pouch',content:'Testing cables travel inside an opal pouch with a padded sleeve.',category:'workflow',operation:'create',evidence:'user_reported'});
 assert.equal(related.status,'applied',JSON.stringify(related));
 const work=await engine.capture({title:'Quartz inspection',content:'Completed isolated quartz boundary checks; deployment impact remains unknown.',category:'work_log',format:'vault_native',operation:'create',evidence:'user_reported',contribution:{id:'quartz',eventId:'first',attribution:'individual',status:'completed',date:'2026-12-08'}});
 assert.equal(work.status,'applied',JSON.stringify(work));
});
