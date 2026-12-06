import { createHash } from "node:crypto";
import { LoadedPage, Vault } from "./vault.js";
import { revision } from "./retrieval.js";
import { contributionRecordSchema, ContributionRecord, eventDate } from "./contribution-model.js";
import { resolveProject } from "./config.js";
import { RecordEntry, readRecords, sourceOf } from "./structured-records.js";
import { z } from "zod";
export type ContributionEntry = RecordEntry<ContributionRecord>;
export const readContributionRecords = (page:LoadedPage) => readRecords(page,"contribution",contributionRecordSchema);
const querySchema=z.object({from:eventDate.optional(),to:eventDate.optional(),project:z.string().max(200).optional(),cursor:z.string().max(1500).optional(),limit:z.number().int().min(1).max(100).default(25),maxContextChars:z.number().int().min(2048).max(100000).optional()}).strict().refine(q=>!q.from||!q.to||q.from<=q.to);
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export interface EnumerationResult {status:string;message?:string;records?:ContributionEntry[];nextCursor?:string|null;total?:number;snapshot?:string;completeness?:{scanComplete:boolean;recordsWellFormed:boolean;dateRangeComplete:boolean;unknownDateCount:number;legacyCount:number;outsideRangeCount:number;legacyPaths:string[];legacyPathsTruncated:boolean;issues:{path:string;line?:number;reason:string}[];issuesTruncated:boolean;exclusions:string[];hiddenAndReservedPathsExcluded:boolean;};}
export async function enumerateContributions(vault:Vault,input:unknown):Promise<EnumerationResult> {
 const q=querySchema.safeParse(input);if(!q.success)throw Error("Invalid contribution range or pagination arguments.");
 const {cursor,limit,maxContextChars,...filters}=q.data;
 const project=filters.project?resolveProject(vault.options.projects??[],filters.project)?.id:undefined;
 if(filters.project&&!project)throw Error("Unknown project.");
 const {scan,entries:dedup,issues,legacyCount,legacyPaths}=await collectContributions(vault);
 let unknownDateCount=0,outsideRangeCount=0;
 // Detect conflicting identities across the entire scan before filtering dates/projects.
 const filtered=dedup.filter(e=>{
  if(project&&!e.record.projects.includes(project))return false;
  const c=e.record.contribution,start=c.date??c.dateRange?.start,end=c.date??c.dateRange?.end;
  if(!start)unknownDateCount++;
  if(start&&((filters.from&&(end??start)<filters.from)||(filters.to&&start>filters.to))){outsideRangeCount++;return false;}
  return true;
 });
 const recordsWellFormed=!issues.some(i=>i.reason.startsWith("Malformed")||i.reason.startsWith("Conflicting")||i.reason.startsWith("Unknown"));
 const queryHash=digest({...filters,project});
 const snapshot=digest({queryHash,notes:scan.pages.map(p=>[p.relPath,revision(p)]).sort(),exclusions:vault.options.excludeFolders,issues});
 let offset=0;
 if(cursor){try{const c=JSON.parse(Buffer.from(cursor,"base64url").toString());if(c.snapshot!==snapshot||c.queryHash!==queryHash||!Number.isInteger(c.offset)||c.offset<0||c.offset>filtered.length)return {status:"stale_cursor",message:"Snapshot or query changed; restart enumeration."};offset=c.offset;}catch{throw Error("Invalid contribution cursor.");}}
 const budget=Math.min(maxContextChars??vault.limits.maxContextChars,vault.limits.maxContextChars);
 const output={status:"ok",records:[] as ContributionEntry[],nextCursor:null as string|null,total:filtered.length,
  completeness:{scanComplete:scan.issues.length===0,recordsWellFormed,dateRangeComplete:scan.issues.length===0&&recordsWellFormed&&unknownDateCount===0&&legacyCount===0,unknownDateCount,legacyCount,outsideRangeCount,legacyPaths:legacyPaths.slice(0,10),legacyPathsTruncated:legacyPaths.length>10,issues:issues.slice(0,10),issuesTruncated:issues.length>10,exclusions:vault.options.excludeFolders??[],hiddenAndReservedPathsExcluded:true},snapshot};
 const setCursor=(end:number)=>output.nextCursor=end<filtered.length?Buffer.from(JSON.stringify({snapshot,queryHash,offset:end})).toString("base64url"):null;
 let end=offset;
 while(end<filtered.length&&output.records.length<limit){output.records.push(filtered[end]);setCursor(end+1);if(JSON.stringify(output).length>budget){output.records.pop();break;}end++;}
 setCursor(end);
 if(end===offset&&end<filtered.length)return {status:"budget_too_small",message:"One record or completeness metadata exceeds the context budget; increase the configured limit.",snapshot};
 if(JSON.stringify(output).length>budget)return {status:"budget_too_small",message:"Completeness metadata exceeds budget; use a larger configured limit.",snapshot};
 return output;
}

export async function collectContributions(vault:Vault,providedScan?:Awaited<ReturnType<Vault["scanPages"]>>) {
 const scan=providedScan??await vault.scanPages();
 const entries:ContributionEntry[]=[],issues:{path:string;line?:number;reason:string}[]=scan.issues.map(i=>({path:i.path,reason:i.reason}));
 let legacyCount=0;const legacyPaths:string[]=[];
 for(const page of scan.pages){
  const parsed=readContributionRecords(page);issues.push(...parsed.issues);
  if(!parsed.entries.length&&(page.frontmatter.type==="journal"||/work.?log|contribution/i.test(page.relPath))){legacyCount++;legacyPaths.push(page.relPath);}
  for(const e of parsed.entries){
   if(e.record.projects.some(id=>!(vault.options.projects??[]).some(p=>p.id===id)))issues.push({path:e.path,line:e.line,reason:"Unknown project association; inspect this record before reporting."});
   entries.push(e);
  }
 }
 entries.sort((a,b)=>a.record.contribution.id.localeCompare(b.record.contribution.id)||a.record.contribution.eventId.localeCompare(b.record.contribution.eventId)||a.path.localeCompare(b.path)||a.line-b.line);
 const dedup:ContributionEntry[]=[],seen=new Map<string,ContributionEntry>();
 for(const e of entries){const c=e.record.contribution,key=c.id+"/"+c.eventId,prior=seen.get(key);
  if(prior){if(JSON.stringify(prior.record)===JSON.stringify(e.record)){prior.sources??=[sourceOf(prior)];prior.sources.push(sourceOf(e));issues.push({path:e.path,line:e.line,reason:"Mirrored event omitted; canonical source retained."});continue;}
   issues.push({path:e.path,line:e.line,reason:"Conflicting payload for the same contribution/event identity; both sources retained."});}
  else seen.set(key,e);dedup.push(e);
 }
 return {scan,entries:dedup,issues,legacyCount,legacyPaths};
}
