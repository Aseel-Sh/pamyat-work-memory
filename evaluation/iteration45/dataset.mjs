// Fictional source material and judgments, authored before any competitive run.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
export const dir = fileURLToPath(new URL('.', import.meta.url));
export const sha = text => createHash('sha256').update(text).digest('hex');
export function engineering() {
  const specs = [
    ['aurora','Aurora Lantern','ALN','Cedar Harbor','cedar','envelope','SIG409','verifyEnvelope','ledger worker','pnpm test:signatures','Node 22','Mira','signature-validation','distributed tracing'],
    ['cedar','Cedar Harbor','CDH','Quartz Orchard','quartz','receipt','ACK812','ackReceipt','receipt broker','npm run test:receipts','Node 24','Tomas','receipt-deduplication','idempotency'],
    ['quartz','Quartz Orchard','QZO','Lyra Bridge','lyra','snapshot','SNAP503','commitSnapshot','snapshot writer','cargo test snapshot_commit','Rust 1.85','Nadia','snapshot-rollback','write-ahead logging'],
    ['lyra','Lyra Bridge','LYR','Nimbus Forge','nimbus','packet','PKT208','decodePacket','packet relay','pytest tests/test_decoder.py','Python 3.13','Eli','packet-decoding','binary framing'],
    ['loom','Aurora Loom','ALM','Aurora Lantern','aurora','pattern','PAT612','compilePattern','pattern compiler','dotnet test Pattern.Tests','dotnet 8','Sana','pattern-compilation','dependency injection'],
    ['nimbus','Nimbus Forge','NIM','Aurora Loom','loom','manifest','MAN417','publishManifest','manifest publisher','go test ./manifest','Go 1.23','Omar','manifest-publication','content-addressed storage'],
  ];
  const projects = specs.map(([id,name,abbr,,target])=>({id,name,abbreviations:[abbr],aliases:[`${name} Renewal`],relationships:[{type:'depends_on',target}]}));
  const notes=[], questions=[];
  const addQ=(id,query,relevant,category,options={})=>questions.push({id,split:sha(id).slice(0,2).match(/^[0-3]/)?'development':'held-out',query,category,relevant,...options});
  for (const [id,name,abbr,dep,depId,item,error,method,worker,command,environment,person,task,skill] of specs) {
    const files={};
    const add=(kind,title,body,extra='')=>{
      const path=`${name}/${kind}.md`; files[kind]=path;
      notes.push({path,project:id,content:`---\ntitle: ${title}\nprojects: [${id}]\n${extra}---\n# ${title}\n\n${body}`}); return path;
    };
    const arch=`${name} sends signed ${item}s to its ${worker} over HTTPS with mutual TLS.`;
    const architecture=add('Architecture',`${name} architecture`,`## Communication\nSource-supported: ${arch}\nThe ${method} function rejects unsigned ${item}s before persistence.\n## Dependencies\n${abbr} depends_on ${dep} for durable acknowledgements.\n## Retry design\nDecision: ${abbr} uses exponential backoff with jitter to avoid synchronized retries.\nSource: fictional design review 2026-11-16.\n## Open question\nUnresolved: Who owns retention for rejected ${item}s?`);
    const setup=add('Setup',`${name} developer setup`,`## Requirements\n${abbr} uses ${environment}; run ${command} for the isolated validation suite.\n## Local ports\nThe development ${worker} listens on port ${7100+specs.findIndex(s=>s[0]===id)}. Production ports are not documented.\n## Failure diagnosis\nIf the local certificate is missing, regenerate the fictional development certificate. Never copy production credentials.\n## Source\nFictional repository: ${id}/README.md; setup verified by ${person} on 2026-11-17.`);
    const trouble=add('Incident',`${name} ${error} investigation`,`## Symptoms\n${abbr} returned ${error} after certificate rotation on ${environment}.\n## Failed approach\nRestarting the ${worker} did not resolve ${error}. Repeating rotation also failed.\n## Hypothesis\nHypothesis: A stale credential cache may retain the previous certificate.\n## Verified solution\nVerified finding: Evicting the stale credential cache resolved ${error} in an isolated worker.\nVerification: ${person} ran ${command}; three isolated requests succeeded on 2026-11-18. Production is unverified.\n## Prevention\nProposed: Add a rotation cache-invalidation check. This prevention is untested.\nSource: fictional incident ${abbr}-42.`);
    const meeting=add('Meeting',`${name} organized review`,`## Decisions\nPlanned: ${abbr} will move signature checking ahead of queue persistence. No deployment has occurred.\n## Assignments\n${person} owns the isolated validation tests. The platform team owns the production rollout.\n## Questions\nUnresolved: Who approves rejected-${item} retention?\n## Work mentioned\nContribution ${abbr}-SIG-18: ${person} implemented isolated validation tests, also recorded in the work log; this is the same accomplishment, not another delivery.`, 'type: source\ndate: 2026-11-19\n');
    const old=add('Decision-old',`${name} earlier storage decision`,`## Storage decision\nSuperseded: ${abbr} previously used an in-process queue. This is historical context.\nSource: fictional review 2026-10-01.`, `conflict_key: ${id}-queue\nevidence: superseded\nsuperseded_by: ["${name}/Decision-current.md"]\n`);
    const current=add('Decision-current',`${name} current storage decision`,`## Storage decision\nImplemented: ${abbr} now uses a durable disk queue. The in-process queue was retired on 2026-11-20.\nSource: fictional deployment record ${abbr}-DEP-20.\n## Proposed change\nPlanned: A broker migration was proposed but not implemented.`, `conflict_key: ${id}-queue\n`);
    const work=add('Worklog',`${name} individual contributions`,`## Completed contribution\nDate: 2026-11-18. Contribution ID: ${abbr}-SIG-18. Individual: ${person}. Task: ${task}.\nCompleted: ${person} implemented isolated validation tests. Evidence: ${command}, three isolated requests passed. Outcome: local validation coverage added; production impact is unknown.\n## Ongoing work\nDate: 2026-11-19. ${person} investigated ${error}; production verification remains blocked on access approval.\n## Learning\n${person} learned ${skill} while investigating the ${worker}. This is learning, not a production delivery.\n## Team work\nThe platform team released a dashboard. ${person}'s personal contribution to that release is not documented.\n## Planned work\nPlanned: add a rotation regression check next week. No completion evidence exists.\n## Feedback\nOn 2026-11-20 the fictional reviewer praised ${person}'s reproducible isolated test procedure.`, 'type: journal\ndate: 2026-11-18\n');
    const goal=add('Goal',`${name} reliability learning goal`,`## Goal\n${person}'s goal is to learn ${skill} and independently diagnose a validation incident.\n## Evidence of progress\nLearning recorded on 2026-11-18 in [[${name}/Worklog]]. The isolated validation tests support progress, but the goal's final review is still pending.\nMilestone: explain the ${worker}'s validation boundary. No goal-completion decision is recorded.`);
    const handbook=add('Handbook',`${name} mixed handbook`,`## Office seating\n${'Desk allocation and lunch orders are unrelated office topics.\n'.repeat(180)}\n## Recovery thresholds\nDecision: ${abbr} closes its circuit breaker after four successful probes, ten seconds apart.\n## Cafeteria\n${'Coffee supplies and bicycle racks are unrelated.\n'.repeat(100)}`);
    const R=(path,...needles)=>({path,needles});
    const qs=[
      [`How does ${abbr} communicate with its ${worker}?`,[R(architecture,'over HTTPS with mutual TLS')],'architecture'],
      [`What does ${method} reject before persistence?`,[R(architecture,`rejects unsigned ${item}s`)],'identifier'],
      [`Why does ${abbr} use exponential backoff with jitter?`,[R(architecture,'avoid synchronized retries')],'architecture'],
      [`How does ${name} Renewal deliver authenticated traffic?`,[R(architecture,'over HTTPS with mutual TLS')],'paraphrase'],
      [`Which service does ${abbr} depend on for durable acknowledgements?`,[R(architecture,`depends_on ${dep}`)],'dependency'],
      [`What runtime is required to develop ${abbr}?`,[R(setup,environment)],'setup'],
      [`Which command tests ${abbr} validation locally?`,[R(setup,command)],'identifier'],
      [`What is the local development port for ${abbr}?`,[R(setup,`port ${7100+specs.findIndex(s=>s[0]===id)}`)],'setup'],
      [`How should a missing local certificate be handled in ${abbr}?`,[R(setup,'regenerate the fictional development certificate')],'setup'],
      [`Have we seen ${error} after certificate rotation?`,[R(trouble,`returned ${error} after certificate rotation`)],'troubleshooting'],
      [`Which attempted fixes failed for ${error}?`,[R(trouble,'did not resolve', 'Repeating rotation also failed')],'troubleshooting'],
      [`What fixed ${error} and what evidence supports it?`,[R(trouble,'Evicting the stale credential cache','three isolated requests succeeded')],'troubleshooting'],
      [`Was the ${error} cache invalidation prevention tested?`,[R(trouble,'This prevention is untested')],'state'],
      [`How was the ${abbr} credential problem remedied?`,[R(trouble,'Evicting the stale credential cache')],'paraphrase'],
      [`What did the ${abbr} organized review decide about signature checking?`,[R(meeting,'No deployment has occurred')],'meeting'],
      [`Who owns ${abbr} isolated tests versus production rollout?`,[R(meeting,`${person} owns`, 'platform team owns')],'attribution'],
      [`What question about rejected-${item} retention remains open?`,[R(meeting,'Who approves')],'open-question'],
      [`What changed in ${abbr} storage between October and November?`,[R(old,'in-process queue'),R(current,'durable disk queue')],'temporal'],
      [`Which ${abbr} queue decision is superseded and which is implemented?`,[R(old,'Superseded:'),R(current,'Implemented:')],'contradiction'],
      [`Is the ${abbr} broker migration already implemented?`,[R(current,'not implemented')],'state'],
      [`What did ${person} personally accomplish in ${abbr} during November 16–22, 2026?`,[R(work,'implemented isolated validation tests')],'accomplishment'],
      [`What evidence supports ${person}'s ${task} contribution?`,[R(work,command,'three isolated requests passed')],'accomplishment'],
      [`Which ${abbr} tasks were completed and which remain planned?`,[R(work,'Completed:', 'Planned:')],'accomplishment'],
      [`What ${skill} learning did ${person} document?`,[R(work,`learned ${skill}`)],'learning'],
      [`What blocks ${person}'s ${abbr} production verification?`,[R(work,'blocked on access approval')],'blocked'],
      [`Did ${person} personally deliver the team's ${abbr} dashboard?`,[R(work,'personal contribution to that release is not documented')],'attribution'],
      [`What progress and remaining milestone support ${person}'s reliability goal?`,[R(work,`learned ${skill}`),R(goal,'final review is still pending')],'goal'],
      [`What is ${abbr}'s circuit breaker recovery threshold?`,[R(handbook,'four successful probes, ten seconds apart')],'long-note'],
      [`What is ${abbr}'s quantum flux calibration password?`,[],'missing'],
      [`What salary increase resulted from ${person}'s ${abbr} work?`,[],'missing'],
    ];
    qs.forEach(([query,relevant,category],i)=>addQ(`${id}-${String(i+1).padStart(2,'0')}`,query,relevant,category,{project:id}));
    addQ(`${id}-dedup`, `How many distinct accomplishments are described by ${abbr}-SIG-18 in the meeting and work log?`,[R(work,`${abbr}-SIG-18`),R(meeting,`${abbr}-SIG-18`)],'double-counting',{project:id});
    addQ(`${id}-cross`, `How do ${name} and ${dep} relate?`,[R(architecture,`depends_on ${dep}`)],'cross-project',{projects:[id,depId]});
  }
  addQ('ambiguous-aurora','What does Aurora do?',[],'ambiguous');
  addQ('unsupported-professional','What documented promotion did the engineer receive?',[],'missing');
  return {format:1,fictional:true,projects,notes,questions};
}
export async function freeze() {
  const dataset=JSON.stringify(engineering(),null,2)+'\n';
  const lock={sha256:sha(dataset),questionCount:engineering().questions.length,protocol:'Judgments and splits fixed before any run; no tuning on held-out results. Correlated template families are disclosed.'};
  try { const existing=JSON.parse(await readFile(dir+'freeze.json','utf8')); if(existing.sha256!==lock.sha256)throw Error('Frozen benchmark changed; do not overwrite judgments after results.'); }
  catch(error){if(error.code!=='ENOENT')throw error; await writeFile(dir+'engineering.json',dataset); await writeFile(dir+'freeze.json',JSON.stringify(lock,null,2)+'\n');}
  return lock;
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(await freeze());
