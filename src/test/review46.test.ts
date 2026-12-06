import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { Vault } from "../vault.js";
import { CaptureEngine } from "../capture.js";
import { captureSchema, captureBlock, editExisting } from "../capture-model.js";
import { revision } from "../retrieval.js";
import { excerpt, evidence, sections } from "../passages.js";
import { installProfile, verifyProfile } from "../work-profile.js";
const request = {title:"Clarification",content:"A fictional durable clarification.",category:"concept",evidence:"user_reported"};
async function fixture(t: {after(fn:()=>Promise<unknown>):void}) {
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"pamyat-review46-"));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 return {root,vault:await Vault.open(root,{workMode:true,readOnly:false})};
}
test("review C1: replacing a complete captured section removes obsolete internal markers but preserves human comments",async t=>{
 const {root,vault}=await fixture(t);const old=captureBlock(captureSchema.parse({...request,title:"Section"}),"a".repeat(64),"2026-11-01T00:00:00Z");
 await fs.writeFile(path.join(root,"Note.md"),"# Note\n\n"+old+"\n<!-- human comment -->\n\n## Other\nKeep me.\n");const page=(await vault.load("Note.md"))!;
 const r=captureSchema.parse({...request,operation:"replace_section",target:{path:"Note.md",revision:revision(page),headings:["Note","Section"]}});
 const updated=editExisting(page,r,captureBlock(r,"b".repeat(64),"2026-11-02T00:00:00Z"),4000);
 assert.ok(!updated.includes("pamyat:capture:"+"a".repeat(64)));assert.ok(!updated.includes("pamyat:end:"+"a".repeat(64)));assert.ok(updated.includes("<!-- human comment -->"));assert.ok(updated.includes("Keep me."));
});
test("review C2: a claimed source section must contain its supporting excerpt",async t=>{
 const {root,vault}=await fixture(t);await fs.writeFile(path.join(root,"Source.md"),"# Source\n## Claimed\nQueue behavior is unknown.\n## Other\nThe worker rejects unsigned envelopes.\n");const page=(await vault.load("Source.md"))!;
 const r=await new CaptureEngine(vault).capture({...request,source:{type:"technical_documentation",note:{path:"Source.md",revision:revision(page),headings:["Source","Claimed"]},excerpt:"The worker rejects unsigned envelopes."}});
 assert.equal(r.status,"rejected");
});
test("review C3: blank lines and indentation retain exact passage lines",()=>{
 const result=excerpt({headings:[],startLine:7,endLine:10,text:"\n    alpha\n\nbeta"},[],100);
 assert.equal(result.text,"\n    alpha\n\nbeta");assert.equal(result.startLine,7);assert.equal(result.endLine,10);
});
test("review C4: overlapping evidence records disclose mixed states and exact record spans",async t=>{
 const {root,vault}=await fixture(t);const a=captureBlock(captureSchema.parse({...request,evidence:"ai_explanation"}),"a".repeat(64),"2026-11-01T00:00:00Z"),b=captureBlock(captureSchema.parse({...request,evidence:"user_reported"}),"b".repeat(64),"2026-11-02T00:00:00Z");
 await fs.writeFile(path.join(root,"Note.md"),a+"\n"+b);const page=(await vault.load("Note.md"))!;
 const labels=evidence(page,{headings:[],startLine:1,endLine:100,text:page.body});assert.ok(labels.some(x=>x.kind==="mixed_evidence"));assert.ok(labels.filter(x=>x.kind==="ai_explanation"||x.kind==="user_reported").every(x=>x.basis.includes("lines")));
});
test("review C5: generated profile cannot be installed inside the indexed vault",async t=>{
 const {root}=await fixture(t);const config=path.join(path.dirname(root),path.basename(root)+".local.json");t.after(()=>fs.unlink(config));await fs.writeFile(config,JSON.stringify({vaultPath:root,readOnly:true}));
 await assert.rejects(installProfile(path.join(root,"MemoryIntegration"),config),/vault/i);
});

test("review C3: fenced nested headings and long truncated lines preserve exact source spans",async t=>{
 const {root,vault}=await fixture(t);const text='---\ntitle: Source\n---\n\n# Source\n\n## Nested\n\n```text\n# Not a heading\n```\n\n'+"needle ".repeat(1000)+"\n";
 await fs.writeFile(path.join(root,"Lines.md"),text);const page=(await vault.load("Lines.md"))!;
 const spans=sections(page);assert.ok(!spans.some(s=>s.headings.includes("Not a heading")));
 for(const span of spans){const e=excerpt(span,["needle"],160);const source=text.split("\n").slice(e.startLine-1,e.endLine).join("\n");assert.ok(e.partialLine?source.startsWith(e.text):source===e.text);}
 const e=excerpt({headings:[],startLine:1,endLine:2,text:"\n"+"x".repeat(500)},[],160);assert.equal(e.text.length,160);assert.equal(e.partialLine,true);assert.equal(e.endLine,2);
});

test("review C5: a later config change cannot make a private profile part of the vault",async t=>{
 const {root}=await fixture(t);const vaultRoot=path.join(root,"Vault"),profile=path.join(root,"Profile"),config=path.join(root,"private.json");await fs.mkdir(vaultRoot);
 await fs.writeFile(config,JSON.stringify({vaultPath:vaultRoot,readOnly:true}));await installProfile(profile,config);
 await fs.writeFile(config,JSON.stringify({vaultPath:root,readOnly:true}));await assert.rejects(verifyProfile(profile),/vault/i);
});
