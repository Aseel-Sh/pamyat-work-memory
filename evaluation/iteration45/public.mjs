// LongMemEval-S supporting-session retrieval only. Preserve all sessions per selected question.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dir, sha } from './dataset.mjs';
import { evaluate } from './run.mjs';
const filename=path.resolve(dir,'../../.benchmark-cache/longmemeval_s_cleaned.json');
const raw=await readFile(filename);
const versions=JSON.parse(await readFile(dir+'versions.json','utf8'));
if(sha(raw)!==versions.publicDataset.sha256)throw Error('Public dataset changed');
const all=JSON.parse(raw.toString('utf8')); const sorted=[...all].sort((a,b)=>a.question_id.localeCompare(b.question_id));
const selected=[];
for(const type of [...new Set(sorted.map(q=>q.question_type))].sort()) selected.push(...sorted.filter(q=>q.question_type===type&&!q.question_id.endsWith('_abs')).slice(0,2));
selected.push(...sorted.filter(q=>q.question_id.endsWith('_abs')).slice(0,2));
const report={dataset:versions.publicDataset,selection:'First two lexicographic non-abstention question ids per question_type, plus first two _abs ids. All original sessions/turns preserved.',subset:selected.map(q=>({id:q.question_id,type:q.question_type,sessionCount:q.haystack_sessions.length,answerSessionIds:q.answer_session_ids,questionDate:q.question_date})),results:[]};
// Process one question at a time: systems get the same complete haystack, not an answer-only oracle.
for(const q of selected){
  const pathFor=id=>'Sessions/'+id.replace(/[^\w.-]/g,'_')+'.md';
  const notes=q.haystack_sessions.map((session,i)=>({path:pathFor(q.haystack_session_ids[i]),content:`---\ndate: ${JSON.stringify(q.haystack_dates[i])}\n---\n# Conversation ${q.haystack_session_ids[i]}\n\n`+session.map((turn,j)=>`## Turn ${j+1}: ${turn.role}\n${turn.content}\n`).join('\n')}));
  const ids=new Set(q.haystack_session_ids);
  const relevant=q.question_id.endsWith('_abs')?[]:q.answer_session_ids.filter(id=>ids.has(id)).map(id=>({path:pathFor(id),needles:[]}));
  if(!q.question_id.endsWith('_abs')&&!relevant.length)throw Error('Missing original answer-session label');
  const result=await evaluate({notes,projects:[],questions:[{id:q.question_id,category:q.question_type,split:'external',query:q.question,relevant}]},'LongMemEval-S-session-retrieval');
  report.results.push(result);
}
await writeFile(dir+'results-public.json',JSON.stringify(report)+'\n');
console.log(`Public retrieval evaluation completed for ${selected.length} questions; no QA model ran.`);
