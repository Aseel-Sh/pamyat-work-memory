/** Deterministic read-only professional inventories. No prose generation or write side effects. */
import { compactProfessionalPage } from "./compact.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Vault } from "./vault.js";
import { revision } from "./retrieval.js";
import { collectContributions, ContributionEntry } from "./contributions.js";
import { eventDate } from "./contribution-model.js";
import { readGoalRecords, GoalEntry } from "./goals.js";
import { RecordIssue, sourceOf } from "./structured-records.js";
import { resolveProject } from "./config.js";
import { assertNoSecrets } from "./secrets.js";

const querySchema = z.object({
  format:z.enum(["full","compact"]).optional(),
  action: z.enum(["report", "goals", "resolve", "evidence"]),
  from: eventDate.optional(), to: eventDate.optional(),
  period: z.enum(["weekly", "monthly", "quarterly", "custom"]).optional(), anchor: eventDate.optional(),
  project: z.string().min(1).max(200).optional(), goal: z.string().min(1).max(128).optional(),
  individualOnly: z.boolean().optional(), actor: z.string().min(1).max(200).optional(),
  audience: z.enum(["personal", "manager"]).default("personal"),
  kind: z.enum(["contribution", "goal"]).default("contribution"), reference: z.string().min(1).max(200).optional(),
  cursor: z.string().max(1500).optional(), limit: z.number().int().min(1).max(100).default(10),
  maxContextChars: z.number().int().min(2048).max(100000).optional(),
}).strict();
type Query = z.infer<typeof querySchema>;
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const unique = <T>(values: T[]) => [...new Set(values)];
const normalized = (text: string) => text.normalize("NFKC").trim().toLowerCase();
const sources = (entry: ContributionEntry | GoalEntry) => entry.sources ?? [sourceOf(entry)];

/** Calendar days are explicit client-local dates, not inferred from host time. Monday starts a week. */
export function reportingPeriod(input: { from?: string; to?: string; period?: Query["period"]; anchor?: string }) {
  if (input.from || input.to) {
    if (!input.from || !input.to || input.from > input.to || input.anchor || input.period && input.period !== "custom") throw Error("Supply an explicit range or a calendar period/anchor.");
    return { from: input.from, to: input.to };
  }
  if (!input.anchor || !input.period || input.period === "custom") throw Error("An explicit reporting range or calendar anchor is required.");
  const start = new Date(input.anchor + "T00:00:00Z"), end = new Date(start);
  if (input.period === "weekly") { start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7); end.setTime(start.valueOf()); end.setUTCDate(end.getUTCDate() + 6); }
  else { start.setUTCDate(1); if (input.period === "quarterly") start.setUTCMonth(Math.floor(start.getUTCMonth() / 3) * 3); end.setTime(start.valueOf()); end.setUTCMonth(end.getUTCMonth() + (input.period === "quarterly" ? 3 : 1)); end.setUTCDate(0); }
  return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}
interface TimedEvent { eventId: string; date?: string; dateRange?: { start: string; end: string }; status: string; updateOf?: string; }
const dates = (event: TimedEvent) => ({ start: event.date ?? event.dateRange?.start, end: event.date ?? event.dateRange?.end });
const eligible = (event: TimedEvent, cutoff: string) => !dates(event).start || dates(event).start! <= cutoff;
const within = (event: TimedEvent, from: string, to: string) => !!dates(event).start && dates(event).start! <= to && dates(event).end! >= from;
/** Never break date ties by filename, capture time or event-id spelling. */
export function statusAtEnd(events: TimedEvent[], cutoff: string, conflicting = false) {
  const known = events.filter(e => eligible(e, cutoff));
  if (!known.length) return { status: "not_yet_recorded", ambiguous: false, basis: [] as string[] };
  const invalidUpdates=known.some(e=>e.updateOf&&(!events.some(parent=>parent.eventId===e.updateOf)||events.some(parent=>parent.eventId===e.updateOf&&dates(e).end&&dates(parent).start&&dates(e).end!<dates(parent).start!)));
  if (conflicting || invalidUpdates || known.some(e => !dates(e).start || dates(e).end! > cutoff)) return { status: "ambiguous", ambiguous: true, basis: known.map(e => e.eventId) };
  const follows = (event:TimedEvent, ancestor:TimedEvent) => {
    const visited=new Set<string>();let current:TimedEvent|undefined=event;
    while(current?.updateOf&&!visited.has(current.eventId)){visited.add(current.eventId);if(current.updateOf===ancestor.eventId)return true;current=known.find(e=>e.eventId===current!.updateOf);}
    return false;
  };
  const latest = known.filter(e => !known.some(other => dates(other).start! > dates(e).end! || other!==e&&e.date&&other.date===e.date&&follows(other,e)));
  if(!latest.length)return {status:"ambiguous",ambiguous:true,basis:unique(known.map(e=>e.eventId))};
  const statuses = unique(latest.map(e => e.status));
  const status = statuses.length === 1 ? statuses[0] : "ambiguous";
  return { status, ambiguous: status === "ambiguous" || status === "unknown", basis: unique(latest.map(e => e.eventId)) };
}
function conflicts(entries: (ContributionEntry | GoalEntry)[], kind: "contribution" | "goal") {
  const seen = new Map<string, string>();
  for (const e of entries) { const id = kind === "goal" ? (e as GoalEntry).record.goal.eventId : (e as ContributionEntry).record.contribution.eventId;
    const payload = JSON.stringify(e.record); if (seen.has(id) && seen.get(id) !== payload) return true; seen.set(id, payload); }
  return false;
}
function clip(values: string[] = []) { return unique(values).slice(0, 3).map(s => s.slice(0, 180)); }
function compactEvent(entry: ContributionEntry) {
  const c=entry.record.contribution;
  return {eventId:c.eventId,...(c.date?{date:c.date}:{}),...(c.dateRange?{dateRange:c.dateRange}:{}),status:c.status,
    evidenceStatus:entry.record.evidenceStatus,verificationAvailable:!!entry.record.verification,
    ...(c.individualContribution?{description:c.individualContribution.slice(0,180)}:{}),
    ...Object.fromEntries((["outcomes","skills","feedback","evidence"] as const).filter(k=>c[k]?.length).map(k=>[k,clip(c[k])]))};
}

type Row = Record<string, unknown>;
export async function professionalInventory(vault: Vault, input: unknown) {
  assertNoSecrets(input); const parsed = querySchema.safeParse(input);
  if (!parsed.success) throw Error("Invalid professional inventory arguments.");
  const q = parsed.data;
  if (["resolve", "evidence"].includes(q.action) && !q.reference) throw Error("Reference required.");
  if (q.action === "goals" && !q.to) throw Error("Explicit goal status cutoff required.");
  const range = q.action === "report" ? reportingPeriod(q) : { from: q.from ?? "0001-01-01", to: q.to ?? "9999-12-31" };
  if (range.from > range.to) throw Error("Invalid date range.");
  const project = q.project ? resolveProject(vault.options.projects ?? [], q.project)?.id : undefined;
  if (q.project && !project) throw Error("Unknown project.");
  const scan = await vault.scanPages(), inventory = await collectContributions(vault, scan);
  const issues: RecordIssue[] = inventory.issues.filter(i=>!i.reason.startsWith("Mirrored")), goals: GoalEntry[] = [], legacyGoals: string[] = [];
  for (const page of scan.pages) {
    const records = readGoalRecords(page); issues.push(...records.issues); goals.push(...records.entries);
    if (!records.entries.length && /(?:^|\/)goals?(?:\/|[ ._-])/i.test(page.relPath)) legacyGoals.push(page.relPath);
  }
  const goalGroups = new Map<string, GoalEntry[]>();
  for (const g of goals) { const list = goalGroups.get(g.record.goal.id) ?? []; list.push(g); goalGroups.set(g.record.goal.id, list); }
  const goalRows: Row[] = [];
  for (const [id, entries] of goalGroups) {
    if (entries.some(e => e.record.projects.some(p => !(vault.options.projects ?? []).some(project => project.id === p)))) issues.push({ path: entries[0].path, reason: "Unknown project association in goal." });
    const conflict = conflicts(entries, "goal");
    if (conflict) issues.push({ path: entries[0].path, reason: "Conflicting goal event identity." });
    const state = statusAtEnd(entries.map(e => e.record.goal), range.to, conflict), dated = entries.filter(e => eligible(e.record.goal, range.to));
    if (!dated.length) continue;
    const latest = dated.filter(e => state.basis.includes(e.record.goal.eventId));
    // Equal/ambiguous dates retain all declarations rather than guessing a current snapshot.
    const declarations = latest.length ? latest : dated;
    const refs = dated.flatMap(sources), origins = unique(declarations.map(e => e.record.goal.origin)), agreements = unique(declarations.map(e => e.record.goal.agreement));
    goalRows.push({ id, asOf: state, origins, originHistory:unique(dated.map(e=>e.record.goal.origin)), agreements, title: declarations[0].record.goal.title,
      declarations: declarations.slice(0, 3).map(e => e.record.goal), declarationCount: declarations.length,
      sources: refs.slice(0, 1), sourceCount: refs.length, detailsLimited: true,
      warnings: [state.ambiguous?"Goal status/date ordering needs review.":undefined, dated.some(e=>!e.record.goal.evidence?.length&&!e.record.verification)?"Supporting goal evidence or verification not recorded for some events.":undefined].filter(Boolean) });
  }
  const knownGoals=new Set(goalRows.map(row=>String(row.id)));
  if(q.goal&&!knownGoals.has(q.goal))throw Error("Unknown stable goal at this cutoff; resolve legacy references explicitly.");
  const grouped = new Map<string, ContributionEntry[]>();
  for (const e of inventory.entries) { const id = e.record.contribution.id, list = grouped.get(id) ?? []; list.push(e); grouped.set(id, list); }
  const rows: Row[] = [], unresolvedGoals = new Set<string>(); let unknownDates = 0, excludedAttribution = 0;
  for (const [id, all] of grouped) {
    const historical = all.filter(e => eligible(e.record.contribution, range.to));
    const relevant = historical.filter(e => !project || e.record.projects.includes(project));
    if (!relevant.length) continue;
    const inPeriod = relevant.filter(e => within(e.record.contribution, range.from, range.to));
    const unknown = relevant.filter(e => !dates(e.record.contribution).start); unknownDates += unknown.length;
    const state = statusAtEnd(historical.map(e => e.record.contribution), range.to, conflicts(all, "contribution"));
    if (!inPeriod.length && !unknown.length && !["ongoing", "blocked", "planned", "ambiguous", "unknown"].includes(state.status)) continue;
    const attributed = unique(historical.map(e => e.record.contribution.attribution));
    if (q.individualOnly && attributed.some(a => a !== "individual") || q.actor && historical.some(e => e.record.contribution.actor !== q.actor)) { excludedAttribution++; continue; }
    const refs = unique(relevant.flatMap(e => e.record.contribution.goals ?? []));
    for (const ref of refs) if (!knownGoals.has(ref)) unresolvedGoals.add(ref);
    const reverse = goals.filter(e => knownGoals.has(e.record.goal.id)&&eligible(e.record.goal, range.to) && e.record.goal.contributions?.includes(id)).map(e => e.record.goal.id);
    const linked = unique([...refs.filter(ref => knownGoals.has(ref)), ...reverse]);
    if (q.goal && !linked.includes(q.goal)) continue;
    const warnings = [];
    if (state.ambiguous) warnings.push("ambiguous_status");
    if (unknown.length) warnings.push("unknown_date");
    if (attributed.includes("unknown") || attributed.length !== 1 || relevant.some(e => !e.record.contribution.actor)) warnings.push("uncertain_attribution");
    if (inPeriod.some(e => !e.record.verification && !e.record.contribution.evidence?.length && !(e.record.source && typeof e.record.source==="object" && ("note" in e.record.source)))) warnings.push("missing_evidence");
    const citations = relevant.flatMap(sources);
    rows.push({ id, taskReferences: unique(relevant.flatMap(e => e.record.contribution.taskReference ? [e.record.contribution.taskReference] : [])),
      asOf: state, workTypes:unique((inPeriod.length?inPeriod:relevant).map(e=>e.record.contribution.workType??"unknown")), attribution: attributed, projects: unique(relevant.flatMap(e => e.record.projects)), goals: linked,
      unresolvedGoalReferences: refs.filter(ref => !knownGoals.has(ref)), periodEventCount: unique(inPeriod.map(e => e.record.contribution.eventId)).length,
      carriedForward: !inPeriod.length, unknownDateCount: unknown.length, events: inPeriod.slice(0, 3).map(compactEvent),
      eventsLimited: inPeriod.length > 3, detailsLimited:true, sources: sources(inPeriod[0]??relevant[0]).slice(0,1), sourceCount: citations.length, warnings });
  }
  let outputRows: Row[] = rows;
  if (q.action === "goals") outputRows = goalRows.filter(row => (!q.goal || row.id === q.goal) && (!project || goalGroups.get(String(row.id))!.some(e => eligible(e.record.goal, range.to) && e.record.projects.includes(project)))).map(row => ({ ...row, linkedContributionIds: rows.filter(c => (c.goals as string[]).includes(String(row.id))).map(c => c.id) }));
  if (q.action === "resolve") {
    const ref = normalized(q.reference!), candidates = q.kind === "goal" ? [...goalGroups].map(([id, es]) => ({ id, exact: normalized(id) === ref || es.some(e => normalized(e.record.goal.title) === ref), match: es.some(e => normalized(e.record.goal.title).includes(ref)), sources: es.flatMap(sources) })) : [...grouped].map(([id, es]) => ({ id, exact: normalized(id) === ref || es.some(e => normalized(e.record.contribution.taskReference ?? "") === ref), match: es.some(e => normalized(e.record.contribution.individualContribution ?? "").includes(ref)), sources: es.flatMap(sources) }));
    outputRows = candidates.filter(c => c.exact || c.match).map(c => ({ id: c.id, match: c.exact ? "exact_reference" : "candidate_only", sources: c.sources.slice(0, 3), sourceCount: c.sources.length }));
  }
  if (q.action === "evidence") {
    const entries = q.kind === "goal" ? goalGroups.get(q.reference!) ?? [] : grouped.get(q.reference!) ?? [];
    outputRows = entries.filter(e => eligible("goal" in e.record ? e.record.goal : e.record.contribution, range.to)).flatMap(e => sources(e).map(source => ({ ...source, eventId: "goal" in e.record ? e.record.goal.eventId : e.record.contribution.eventId, evidenceStatus: e.record.evidenceStatus, verificationAvailable: !!e.record.verification })));
  }
  outputRows.sort((a, b) => String(a.id ?? a.path).localeCompare(String(b.id ?? b.path)) || Number(a.line ?? 0) - Number(b.line ?? 0));
  if (q.audience === "manager") outputRows = outputRows.map(({ events, declarations, title, taskReferences, ...row }) => ({ ...row, narrativeWithheld: true }));
  const { cursor, limit, maxContextChars, ...filters } = q, queryHash = hash(filters);
  const snapshot = hash({ queryHash, pages: scan.pages.map(p => [p.relPath, revision(p)]).sort(), issues, projects: vault.options.projects, exclusions: vault.options.excludeFolders });
  let offset = 0;
  if (cursor) { try { const c = JSON.parse(Buffer.from(cursor, "base64url").toString()); if (c.snapshot !== snapshot || c.queryHash !== queryHash || !Number.isInteger(c.offset) || c.offset < 0 || c.offset > outputRows.length) return { status: "stale_cursor", message: "Scope or snapshot changed; restart all pages." }; offset = c.offset; } catch { throw Error("Invalid inventory cursor."); } }
  const uncertainGoals = goalRows.filter(g => (g.asOf as { ambiguous: boolean }).ambiguous).length;
  const completeness = { scanComplete: !scan.issues.length, recordsWellFormed: !issues.some(i => /^(Malformed|Conflicting|Unknown)/.test(i.reason)),
    unknownDateCount: unknownDates, mirroredSourceCount:inventory.entries.reduce((n,e)=>n+Math.max(0,sources(e).length-1),0), legacyContributionCount: inventory.legacyCount, legacyGoalCount: legacyGoals.length,
    legacyPaths: unique([...inventory.legacyPaths, ...legacyGoals]).slice(0, 5), legacyPathsLimited: inventory.legacyCount + legacyGoals.length > 5,
    unresolvedGoalReferences: [...unresolvedGoals].slice(0, 5), unresolvedGoalCount: unresolvedGoals.size, uncertainGoalCount: uncertainGoals, unknownGoalDateCount: goals.filter(e=>!e.record.goal.date).length,
    excludedAttributionCount: excludedAttribution, issues: issues.slice(0, 5), issuesLimited: issues.length > 5,
    exclusions: vault.options.excludeFolders ?? [], hiddenAndReservedPathsExcluded: true, coverage: "Allowed documented records only; not every actual activity." };
  const statuses = Object.fromEntries(unique(rows.map(r => (r.asOf as { status: string }).status)).map(s => [s, rows.filter(r => (r.asOf as { status: string }).status === s).length]));
  const out = { status: "ok", draft: true, range, audience: q.audience, snapshot, total: outputRows.length,
    counts: { contributions: rows.length, statuses }, completeness, pageComplete: false, nextCursor: null as string | null, items: [] as Row[] };
  const budget = Math.min(maxContextChars ?? vault.limits.maxContextChars, vault.limits.maxContextChars);
  const encoded=()=>q.format==="compact"?compactProfessionalPage(out,!!cursor):out;
  let end = offset;
  const update = () => { out.pageComplete = end === outputRows.length; out.nextCursor = out.pageComplete ? null : Buffer.from(JSON.stringify({ snapshot, queryHash, offset: end })).toString("base64url"); };
  while (end < outputRows.length && out.items.length < limit) { out.items.push(outputRows[end]); end++; update(); if (JSON.stringify(encoded()).length > budget) { out.items.pop(); end--; break; } }
  update();
  if (JSON.stringify(encoded()).length > budget || !out.items.length && end < outputRows.length) return { status: "budget_too_small", message: "Inventory metadata or one item does not fit. Increase the configured budget or use targeted evidence/filters." };
  // Counts describe complete selected identities, never a count of event records or inferred delivery impact.
  return out;
}

export async function professionalResponse(vault:Vault,input:unknown){const page=await professionalInventory(vault,input);const q=querySchema.parse(input);return q.format==="compact"&&"items" in page?compactProfessionalPage(page,!!q.cursor):page;}
