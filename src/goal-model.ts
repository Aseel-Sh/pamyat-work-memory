/** Append-only professional goal snapshots; agreement is explicit, not inferred from origin. */
import { z } from "zod";
import { eventDate, identity } from "./contribution-model.js";
const text = z.string().trim().min(1).max(2000), list = z.array(text).max(20).optional();
export const goalSchema = z.object({
  id: identity, eventId: identity, title: text, description: text.optional(),
  origin: z.enum(["manager", "pa", "self", "ai_suggested", "unknown"]),
  agreement: z.enum(["suggested", "agreed", "unknown"]).default("unknown"),
  agreementEvidence: text.optional(),
  date: eventDate.optional(), startDate: eventDate.optional(), targetDate: eventDate.optional(), category: text.optional(),
  status: z.enum(["proposed", "active", "paused", "completed", "replaced", "unknown"]).default("unknown"),
  milestones: z.array(z.object({ id: identity, title: text, status: z.enum(["planned", "ongoing", "completed", "blocked", "unknown"]), evidence: list }).strict()).max(20).optional(),
  successCriteria: list, contributions: z.array(identity).max(50).optional(), learning: list,
  evidence: list, feedback: list, progress: list, updateOf: identity.optional(), replaces: identity.optional(),
}).strict().refine(g => !g.startDate || !g.targetDate || g.startDate <= g.targetDate)
  .refine(g => g.updateOf !== g.eventId && g.replaces !== g.id)
  .refine(g => g.agreement !== "agreed" || !!g.agreementEvidence)
  .refine(g => !["active", "completed", "paused"].includes(g.status) || g.agreement === "agreed");
export type Goal = z.infer<typeof goalSchema>;
export const goalRecordSchema = z.object({
  version: z.literal(1), goal: goalSchema, projects: z.array(z.string()).max(20),
  evidenceStatus: z.enum(["source_supported", "user_reported", "verified_finding", "ai_explanation", "hypothesis", "unverified_suggestion"]),
  source: z.unknown().optional(), verification: text.optional(), capturedAt: z.string(),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict();
export type GoalRecord = z.infer<typeof goalRecordSchema>;
export function renderGoal(record: GoalRecord) {
  const g = record.goal;
  return `Goal: ${g.title} (${g.id}); ${g.status}; origin: ${g.origin}; agreement: ${g.agreement}\n` +
    "```pamyat-goal\n" + JSON.stringify(record, null, 2) + "\n```";
}
