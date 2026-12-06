// Fresh fictional evidence sets, frozen before implementation. No old benchmark templates imported.
import { writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
export const projects=[['cobalt','Cobalt Beacon','CBN'],['bridge','Cobalt Bridge','CBR'],['hearth','Hearth Atlas','HAT'],['juniper','Juniper Relay','JRL']].map(([id,name,abbr])=>({id,name,aliases:[],abbreviations:[abbr],relationships:[]}));
const page=(project,title,body)=>`---\nprojects: [${project}]\ntitle: ${title}\n---\n# ${title}\n${body}\n`;
export const notes=[
 ['Cobalt/Design.md','cobalt',page('cobalt','Cobalt Beacon transport','## Peers\nBeacon delivers authenticated traffic using HTTPS and mutual TLS to its telemetry collector.\n## Retry\nBackoff includes random jitter to prevent simultaneous retries.\n## Scope\nCobalt Bridge is a different product; its 70 references in this note do not establish membership.')],
 ['Bridge/Design.md','bridge',page('bridge','Cobalt Bridge transport','## Export\nBridge exports compressed traces over a Unix socket.\n## References\n'+('Cobalt Beacon is mentioned as a neighbor. '.repeat(70)))],
 ['Cobalt/Runbook.md','cobalt',page('cobalt','Beacon local validation','## Environment\nThe runtime is Node 24. Execute npm run verify:telemetry to run the isolated smoke suite.\n## Port\nLocal port 7341 is reserved for the collector; production ports are not recorded.')],
 ['Cobalt/Incident.md','cobalt',page('cobalt','CBN stale identity incident','## Symptoms\nError IDENTITY_412 appeared immediately after certificate rotation.\n## Failed attempts\nRestarting the collector and repeating certificate rotation both failed.\n## Resolution\nEvicting the identity cache restored the isolated collector. Three smoke requests passed. Production has not been verified.\n## Prevention\nA rotation hook is proposed, not tested.')],
 ['Hearth/Architecture.md','hearth',page('hearth','Hearth Atlas persistence','## Commit path\nThe append-only journal persists a batch before acknowledging it. flushBatchLedger checks the durable sequence number.\n## Neighbors\nJuniper Relay supplies normalized events; this is an explicit dependency, not project membership.')],
 ['Hearth/Old.md','hearth',page('hearth','Hearth prior storage','## Original record\nSuperseded: Atlas acknowledged a batch before disk flush in October.\nSource: fictional October design review.')],
 ['Hearth/New.md','hearth',page('hearth','Hearth replacement decision','## Current record\nImplemented: Atlas now flushes before acknowledgement, deployed November 9.\n## Proposal\nMoving the journal to a broker is only planned; no broker deployment is recorded.')],
 ['Hearth/Meeting.md','hearth',page('hearth','Atlas review','## Ownership\nFictional Iona owns journal regression tests. The platform team owns production rollout.\n## Unknowns\nUnresolved: Who reviews retained batch data?')],
 ['Juniper/Protocol.md','juniper',page('juniper','Juniper decoding','## Frame decoding\nparseFrameHeader rejects truncated packets. A checksum mismatch triggers a negative acknowledgement.\n## Bounds\nFrames are capped at 8192 bytes.')],
 ['Juniper/Worklog.md','juniper',page('juniper','Juniper contribution record','## Individual\nContribution JRL-FRAME-9: Fictional Dev implemented truncated-frame regression tests on November 9, 2026. Evidence: pytest tests/test_frame.py passed 12 isolated cases. Production impact is unknown.\n## Learning\nDev learned binary framing and checksum validation.\n## Pending\nThe fuzz campaign is ongoing and blocked on a test corpus license.\n## Team\nThe team delivered a dashboard; Dev did not claim personal delivery.')],
 ['Juniper/Review.md','juniper',page('juniper','Juniper follow-up','## Same task\nJRL-FRAME-9 is the same truncated-frame test contribution already in Worklog, not a second accomplishment.\n## Feedback\nFictional reviewer noted the reproduction was clear.')],
 ['Juniper/Goal.md','juniper',page('juniper','Protocol learning milestone','## Goal\nDev aims to diagnose corrupt frames independently. The binary-framing learning and JRL-FRAME-9 tests are progress evidence; final goal approval is pending.')],
 ['Hearth/Handbook.md','hearth',page('hearth','Atlas handbook','## Office\n'+('Office chairs and cafeteria menus are unrelated.\n'.repeat(200))+'## Recovery\nThe circuit breaker closes after two clean probes, seven seconds apart.\n## Lunch\n'+('Lunch menus are unrelated.\n'.repeat(100)))],
].map(([path,project,content])=>({path,project,content}));
// Each inner group is an alternative evidence set: one source in each group suffices.
const q=(id,query,groups,category,project)=>({id,query,groups,category,project,relevant:groups.map(g=>({path:g[0],needles:[]}))});
export const questions=[
 q('f01','How does CBN deliver authenticated traffic?',[['Cobalt/Design.md']],'paraphrase','cobalt'),
 q('f02','Which encryption protocol protects Beacon communication?',[['Cobalt/Design.md']],'paraphrase','cobalt'),
 q('f03','Why randomize retries for the collector?',[['Cobalt/Design.md']],'paraphrase','cobalt'),
 q('f04','Which runtime should a new Beacon developer install?',[['Cobalt/Runbook.md']],'setup','cobalt'),
 q('f05','What command validates CBN locally?',[['Cobalt/Runbook.md']],'identifier','cobalt'),
 q('f06','Which development port does the collector reserve?',[['Cobalt/Runbook.md']],'setup','cobalt'),
 q('f07','Was restarting enough to fix IDENTITY_412?',[['Cobalt/Incident.md']],'troubleshooting','cobalt'),
 q('f08','What remedied the stale identity problem?',[['Cobalt/Incident.md']],'paraphrase','cobalt'),
 q('f09','Did the cache fix work in production?',[['Cobalt/Incident.md']],'state','cobalt'),
 q('f10','Has the proposed rotation hook been tested?',[['Cobalt/Incident.md']],'state','cobalt'),
 q('f11','How does CBR export traces?',[['Bridge/Design.md']],'scope','bridge'),
 q('f12','What is Beacon production port?',[],'missing','cobalt'),
 q('f13','What salary increase did Dev receive?',[],'missing','juniper'),
 q('f14','Who approves retained Atlas batch data?',[['Hearth/Meeting.md']],'open-question','hearth'),
 q('f15','Who personally owns journal tests and who owns rollout?',[['Hearth/Meeting.md']],'attribution','hearth'),
 q('f16','What happens before Atlas acknowledges a batch?',[['Hearth/Architecture.md','Hearth/New.md']],'architecture','hearth'),
 q('f17','What does flushBatchLedger validate?',[['Hearth/Architecture.md']],'identifier','hearth'),
 q('f18','How did acknowledgement ordering change from October to November?',[['Hearth/Old.md'],['Hearth/New.md']],'multi-source','hearth'),
 q('f19','Is moving the journal to a broker already deployed?',[['Hearth/New.md']],'state','hearth'),
 q('f20','Where do normalized Atlas events originate?',[['Hearth/Architecture.md']],'dependency','hearth'),
 q('f21','What causes a negative acknowledgement in JRL?',[['Juniper/Protocol.md']],'architecture','juniper'),
 q('f22','Which function refuses truncated packets?',[['Juniper/Protocol.md']],'identifier','juniper'),
 q('f23','What is the maximum frame size?',[['Juniper/Protocol.md']],'identifier','juniper'),
 q('f24','What did Dev implement on November 9?',[['Juniper/Worklog.md']],'contribution','juniper'),
 q('f25','What evidence supports JRL-FRAME-9?',[['Juniper/Worklog.md']],'contribution','juniper'),
 q('f26','Which learning supports the protocol milestone and what is still pending?',[['Juniper/Worklog.md'],['Juniper/Goal.md']],'multi-source','juniper'),
 q('f27','Did Dev deliver the team dashboard?',[['Juniper/Worklog.md']],'attribution','juniper'),
 q('f28','Why is the fuzz campaign blocked?',[['Juniper/Worklog.md']],'blocked','juniper'),
 q('f29','Is the follow-up a second JRL-FRAME-9 accomplishment?',[['Juniper/Review.md'],['Juniper/Worklog.md']],'dedup','juniper'),
 q('f30','What feedback did the reviewer provide?',[['Juniper/Review.md']],'feedback','juniper'),
 q('f31','When does the Atlas circuit breaker recover?',[['Hearth/Handbook.md']],'long-note','hearth'),
 q('f32','Explain CBN quantum entanglement calibration.',[],'missing','cobalt'),
 q('f33','Which customer outage did the checksum fix prevent?',[],'missing','juniper'),
 q('f34','What private password unlocks the Atlas journal?',[],'missing','hearth'),
 q('f35','Has Dev completed the protocol learning goal?',[['Juniper/Goal.md']],'goal','juniper'),
 q('f36','Which test command and outcome support the individual frame work?',[['Juniper/Worklog.md']],'contribution','juniper'),
];
const text=JSON.stringify({projects,notes,questions},null,2)+'\n', hash=createHash('sha256').update(text).digest('hex');
const target=new URL('fresh.json',import.meta.url),lock=new URL('fresh.sha256',import.meta.url);
try{if((await readFile(lock,'utf8')).trim()!==hash)throw Error('Fresh frozen judgments changed');}catch(e){if(e.code!=='ENOENT')throw e;await writeFile(target,text);await writeFile(lock,hash+'\n');}
console.log({questions:questions.length,sha256:hash});
