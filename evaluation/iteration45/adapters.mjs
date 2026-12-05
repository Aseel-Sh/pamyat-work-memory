// Evaluation-only adapters. Strata is its exact BM25/tokenizer component, not its full server.
import { DatabaseSync } from 'node:sqlite';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Vault } from '../../dist/vault.js';
import { retrieve } from '../../dist/retrieval.js';
import { parsePage } from '../../dist/frontmatter.js';
import { dir } from './dataset.mjs';
const root=path.resolve(dir,'../..');
export const tokens=s=>(s.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]);
export function window(text,query,max=900){
  const terms=new Set(tokens(query)); const paragraphs=text.split(/\n\s*\n|(?=^## )/m);
  const ranked=paragraphs.map((p,i)=>({p,i,score:tokens(p).reduce((s,t)=>s+(terms.has(t)?1:0),0)})).sort((a,b)=>b.score-a.score||a.i-b.i);
  const chosen=ranked[0]?.p??text; return chosen.slice(0,max);
}
export function bounded(hits,notes,query,budget=6500){
  const out=[];
  for(const h of hits){const note=notes.find(n=>n.path===h.path);const text=h.text??window(note.content,query);const next={path:h.path,text};if(JSON.stringify([...out,next]).length>budget)break;out.push(next);}
  return out;
}
export async function writeVault(vaultRoot,notes,size=notes.length){
  await mkdir(vaultRoot,{recursive:true});
  for(const n of notes){const target=path.join(vaultRoot,n.path);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,n.content);}
  for(let i=notes.length;i<size;i++)await writeFile(path.join(vaultRoot,`Filler-${i}.md`),`# Fictional office record ${i}\n\n${'Furniture reservations, stationery procurement and cafeteria menus. '.repeat(12)}`);
}
export async function createAdapter(name,notes,projects,vaultRoot,dbFile=':memory:'){
  const allowed=(q,p)=>!q.project&&!q.projects || [q.project,...(q.projects??[])].includes(notes.find(n=>n.path===p)?.project);
  if(name==='pamyat'||name==='pamyat-no-registry'){
    const vault=await Vault.open(vaultRoot,{workMode:true,readOnly:true,projects:name==='pamyat-no-registry'?[]:projects,retrieval:{maxResults:20,maxContextChars:100000,maxPassagesPerNote:2,maxExcerptChars:900}});
    return {async search(q,budget=100000){const result=await retrieve(vault,{query:q.query,...(q.project?{project:q.project}:{}),...(q.projects?{projects:q.projects}:{}),limit:20,maxContextChars:budget});return {hits:result.results.map(h=>({path:h.relPath,text:h.passages.map(p=>p.excerpt).join('\n'),score:h.score})),chars:JSON.stringify(result).length,native:result};},close(){}};
  }
  const pages=notes.map(n=>({...parsePage(n.content,path.posix.basename(n.path,'.md')),relPath:n.path}));
  if(name==='upstream'){
    const {searchPages}=await import(pathToFileURL(path.join(root,'.benchmark-cache/components/upstream.mjs')).href);
    return {async search(q){return {hits:searchPages(pages.filter(p=>allowed(q,p.relPath)),{query:q.query,limit:20}).map(h=>({path:h.relPath,text:h.snippet,score:h.score}))};},close(){}};
  }
  if(name==='strata-bm25-component'){
    const {BM25Index}=await import(pathToFileURL(path.join(root,'.benchmark-cache/components/indexing/bm25.js')).href);
    const {tokenize}=await import(pathToFileURL(path.join(root,'.benchmark-cache/components/indexing/tokenizer.js')).href);
    const index=new BM25Index();for(const n of notes)index.addDocument(n.path,tokenize(n.content,{includeBigrams:true}));
    return {async search(q){return {hits:index.search(tokenize(q.query),notes.length).filter(h=>allowed(q,h.docId)).slice(0,20).map(h=>({path:h.docId,score:h.score}))};},close(){}};
  }
  if(name==='sqlite-fts5'){
    const db=new DatabaseSync(dbFile);db.exec("CREATE VIRTUAL TABLE docs USING fts5(path UNINDEXED, content, tokenize='porter unicode61')");
    const insert=db.prepare('INSERT INTO docs(path,content) VALUES (?,?)');db.exec('BEGIN');for(const n of notes)insert.run(n.path,n.content);db.exec('COMMIT');
    const query=db.prepare('SELECT path,bm25(docs) AS score FROM docs WHERE docs MATCH ? ORDER BY score');
    return {async search(q){const terms=[...new Set(tokens(q.query))];return {hits:terms.length?query.all(terms.map(t=>'"'+t.replaceAll('"','""')+'"').join(' OR ')).filter(h=>allowed(q,h.path)).slice(0,20).map(h=>({path:h.path,score:h.score})):[]};},close(){db.close();}};
  }
  throw Error('Unknown evaluation adapter');
}
export async function dataset(){return JSON.parse(await readFile(dir+'engineering.json','utf8'));}
