import {test} from "node:test";
import assert from "node:assert/strict";
import {promises as fs} from "node:fs";
import os from "node:os";
import path from "node:path";
import {compactProfessionalPage,expandProfessionalPage,compactProposal} from "../compact.js";
import {professionalResponse} from "../professional.js";
import {Vault} from "../vault.js";
import {projects} from "../evaluation/fixture.js";
import {createProfessionalFixture} from "../evaluation/professional-fixture.js";
import {workflowFixture,userFact} from "../evaluation/workflow-fixture.js";
test("page defaults reconstruct false, empty, null, conflicting overrides and full revision identifiers",()=>{
 const page={status:"ok",snapshot:"a".repeat(64),completeness:{scanComplete:false},items:[{id:"a",revision:"b".repeat(64),flag:false,list:[],value:null},{id:"b",revision:"b".repeat(64),flag:false,list:[],value:null},{id:"c",revision:"c".repeat(64),flag:true,list:["evidence"],value:0}]};
 const wire=compactProfessionalPage(page,false);assert.deepEqual(expandProfessionalPage(wire),page);assert.ok(JSON.stringify(wire).includes("b".repeat(64)));
 assert.throws(()=>expandProfessionalPage({...wire,metadataRef:"wrong"},page),/Matching/);
});
test("all professional actions retain exact inventory data and completeness across compact pages",async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"pamyat-55-"));t.after(()=>fs.rm(root,{recursive:true,force:true}));await createProfessionalFixture(root,80);const vault=await Vault.open(root,{workMode:true,readOnly:true,projects});
 for(const query of [{action:"report",from:"2026-10-01",to:"2026-10-31"},{action:"goals",to:"2026-10-31"},{action:"evidence",reference:"retry-fix"},{action:"resolve",reference:"FICTION-42"},{action:"report",from:"2026-10-01",to:"2026-10-31",audience:"manager"}]){
  const collect=async(compact:boolean)=>{let cursor,first:any;const items:any[]=[];do{const wire:any=await professionalResponse(vault,{...query,...(compact?{format:"compact"}:{}),cursor,limit:7,maxContextChars:6000});assert.equal(wire.status,"ok");assert.ok(JSON.stringify(wire).length<=6000);const page=expandProfessionalPage(wire,first);first??=page;items.push(...page.items);cursor=page.nextCursor??undefined;}while(cursor);return {items,completeness:first.completeness,counts:first.counts,range:first.range};};
  assert.deepEqual(await collect(true),await collect(false));
 }
});
test("compact capture keeps sealed identity and risks; detailed review and stale approval remain enforced",async t=>{
 const f=await workflowFixture();t.after(f.close);const p:any=await f.call("capture",{request:userFact});assert.equal(p.status,"proposed");assert.equal(p.diff,undefined);assert.equal(String(p.fingerprint).length,64);assert.ok(p.reviewReasons.length);
 const full:any=await f.call("review",{id:p.id});assert.equal(typeof full.diff,"string");assert.equal(full.fingerprint,p.fingerprint);assert.equal((await f.apply(p)).status,"review_required");
 const local=await f.engine.review(p.id,true);assert.equal(local.diff,full.diff);assert.equal(local.source&&JSON.stringify(local.source),JSON.stringify(full.source));
 assert.equal((await f.engine.approveLocally(p.id,p.fingerprint)).status,"reviewed");
 await fs.mkdir(path.dirname(path.join(f.vaultRoot,p.path)),{recursive:true});await fs.writeFile(path.join(f.vaultRoot,p.path),"External target appeared.\n");assert.equal((await f.apply(p)).status,"stale_revision");
 assert.deepEqual(compactProposal({status:"stale_revision",message:"changed"}),{status:"stale_revision",message:"changed"});
});
