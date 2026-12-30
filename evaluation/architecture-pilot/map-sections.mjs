/* Candidate mapping experiment, not an authorization or staleness classifier. */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const stop = new Set('const let var public private protected static async return class function true false null undefined int string bool json yaml yml js ts cs py src test tests config configuration value file files new old change changed set get use using policy the and for from with this of in a an to is are was be it as not on or by at ms'.split(' '));
const terms = (str) => [...new Set(str
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
  .toLowerCase().match(/[a-z][a-z0-9]{2,}/g) || [])].filter(t => !stop.has(t));
function headings(root) {
  const sections = [];
  function visit(dir) {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
      const p = path.join(dir,entry.name);
      if (entry.isDirectory()) { visit(p); continue; }
      if (!entry.isFile() || !/\.md$/i.test(entry.name)) continue;
      if (fs.statSync(p).size > 1024*1024) throw new Error('Oversized note: ' + p);
      const lines = fs.readFileSync(p,'utf8').split(/\r?\n/);
      let title = '(preamble)', start = 1, body = [], fence = null;
      const flush = () => {
        if (body.some(l=>l.trim())) sections.push({ note:path.relative(root,p), heading:title, line:start,
          tokens:terms(title+' '+body.join(' ')).join(' ') });
      };
      lines.forEach((line, i) => {
        const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
        if (marker) { if (!fence) fence = marker[1][0]; else if (fence===marker[1][0]) fence=null; return; }
        if (fence) return;
        if (/^#{1,6}\s/.test(line)) { flush(); title=line.replace(/^#+\s+/,''); start=i+1; body=[]; }
        else body.push(line);
      });
      flush();
    }
  }
  visit(root);
  return sections;
}
export function suggestSections(noteRoot, changes) {
  // Caller supplies only paths and bounded changed-line text for this authorized project.
  // No model call, note edits, persistent index or implicit cross-project search.
  const sections=headings(fs.realpathSync(noteRoot));
  const db=new DatabaseSync(':memory:');
  try {
    db.exec("CREATE VIRTUAL TABLE candidates USING fts5(tokens, tokenize='porter unicode61')");
    const insert=db.prepare('INSERT INTO candidates(rowid,tokens) VALUES (?,?)');
    sections.forEach((s,i)=>insert.run(i+1,s.tokens));
    const query=db.prepare('SELECT rowid, bm25(candidates) AS score FROM candidates WHERE tokens MATCH ? ORDER BY score, rowid LIMIT 10');
    const results=[];
    for (const {source, changedText=''} of changes) {
      const keywords=terms(source+' '+changedText.slice(0,16000)).slice(0,32);
      if (keywords.length<2) { results.push({source,candidates:[],unresolved:true}); continue; }
      const expression=keywords.map(k=>'"'+k+'"').join(' OR ');
      const candidates=query.all(expression).map(r=> {
        const s=sections[Number(r.rowid)-1];
        const known=new Set(s.tokens.split(' '));
        const overlap=keywords.filter(k=>known.has(k));
        return {note:s.note,heading:s.heading,line:s.line,matchedTerms:overlap};
      }).filter(c=>c.matchedTerms.length>=2).slice(0,4);
      results.push({source,candidates,unresolved:candidates.length===0});
    }
    return { classification:'CANDIDATES_ONLY: verify current code and note meaning before any edit', results };
  } finally { db.close(); }
}
