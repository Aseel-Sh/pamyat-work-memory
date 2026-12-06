/** Markdown-embedded contribution events. Stable identity is supplied, never guessed from prose. */
import { z } from "zod";
export const identity=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
export const eventDate=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>{const d=new Date(s+"T00:00:00Z");return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s;});
const text=z.string().trim().min(1).max(2000),list=z.array(text).max(20).optional();
export const contributionSchema=z.object({
 id:identity,eventId:identity,taskReference:text.optional(),actor:text.optional(),
 attribution:z.enum(["individual","team","shared","unknown"]).default("unknown"),
 date:eventDate.optional(),dateRange:z.object({start:eventDate,end:eventDate}).strict().refine(r=>r.start<=r.end).optional(),
 status:z.enum(["planned","ongoing","completed","blocked","unknown"]).default("unknown"),
 workType:z.enum(["delivery","investigation","learning","documentation","collaboration","other","unknown"]).optional(),
 individualContribution:text.optional(),outcomes:list,evidence:list,skills:list,feedback:list,goals:list,
 relatedEvents:z.array(identity).max(20).optional(),updateOf:identity.optional(),
}).strict().refine(c=>!c.date||!c.dateRange);
export type Contribution = z.infer<typeof contributionSchema>;
export const contributionRecordSchema=z.object({
 version:z.literal(1),contribution:contributionSchema,projects:z.array(z.string()).max(20),
 evidenceStatus:z.enum(["source_supported","user_reported","verified_finding","ai_explanation","hypothesis","unverified_suggestion"]),
 verification:text.optional(),source:z.unknown().optional(),capturedAt:z.string(),
 contentHash:z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict();
export type ContributionRecord=z.infer<typeof contributionRecordSchema>;
export const contributionFence="```pamyat-contribution";
export function renderContribution(record:ContributionRecord):string {
 const c=record.contribution;
 return `Contribution: ${c.id}; event: ${c.eventId}; status: ${c.status}; attribution: ${c.attribution}\n`+
  (c.individualContribution?`Individual contribution: ${c.individualContribution}\n`:"")+
  contributionFence+"\n"+JSON.stringify(record,null,2)+"\n```";
}
