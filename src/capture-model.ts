/** Structured capture and surgical Markdown transformations. No semantic extraction. */
import { createHash } from "node:crypto";
import { z } from "zod";
import { CapturePolicy, DEFAULT_CAPTURE } from "./config.js";
import { LoadedPage } from "./vault.js";
import { sections } from "./passages.js";
import { goalSchema, renderGoal } from "./goal-model.js";
import { contributionSchema, renderContribution } from "./contribution-model.js";

export const HASH = /^[a-f0-9]{64}$/;
const noteRef = z.object({
  path: z.string().min(1).max(500), revision: z.string().regex(HASH),
  headings: z.array(z.string().min(1).max(200)).max(6).optional(),
}).strict();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => {
  const date = new Date(`${s}T00:00:00Z`); return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10) === s;
});
export const captureSchema = z.object({
  requestId: z.string().min(1).max(200).optional(),
  title: z.string().trim().min(1).max(200).refine((s) => !/[\r\n]/.test(s)),
  content: z.string().min(1).max(50000).refine((s) => !!s.trim()), category: z.string().regex(/^[a-z][a-z0-9_]{0,49}$/),
  projects: z.array(z.string().min(1).max(200)).max(20).default([]),
  source: z.object({
    type: z.enum(["current_conversation", "historical_conversation", "meeting_notes", "technical_documentation", "user_explanation", "investigation"]),
    reference: z.string().min(1).max(1000).optional(),
    note: noteRef.optional(), excerpt: z.string().min(1).max(4000).optional(),
  }).strict().optional(),
  eventDate: isoDate.optional(),
  evidence: z.enum(["source_supported", "user_reported", "verified_finding", "ai_explanation", "hypothesis", "unverified_suggestion"]).default("unverified_suggestion"),
  state: z.enum(["unknown", "planned", "implemented", "verified"]).default("unknown"),
  verification: z.string().min(10).max(2000).optional(),
  relevantNotes: z.array(noteRef).max(20).default([]),
  suggestedRelationships: z.array(z.object({ project: z.string().max(200), type: z.string().min(1).max(100) }).strict()).max(10).default([]),
  unresolvedQuestions: z.array(z.string().min(1).max(1000)).max(20).default([]),
  operation: z.enum(["create", "append_section", "replace_section", "add_source", "add_link", "decision_update", "supersede", "add_question", "clarification", "none"]).optional(),
  target: z.object({ path: z.string().min(1).max(500), revision: z.string().regex(HASH).optional(),
    headings: z.array(z.string().min(1).max(200)).max(6).optional() }).strict().optional(),
  decisionReason: z.string().min(10).max(2000).optional(),
  conflict: z.boolean().default(false),
  contribution: contributionSchema.optional(),
  goal: goalSchema.optional(),
}).strict();
export type CaptureRequest = z.infer<typeof captureSchema>;
export type Operation = NonNullable<CaptureRequest["operation"]>;

export function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).filter((k) => (value as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
}
export function hash(value: string): string { return createHash("sha256").update(value).digest("hex"); }
export function normalizedContent(value: string): string { return value.normalize("NFKC").replace(/\s+/g, " ").trim(); }
export function capturePolicy(partial?: Partial<CapturePolicy>): CapturePolicy { return { ...DEFAULT_CAPTURE, ...partial, categories: { ...partial?.categories } }; }
export function contentKey(request: CaptureRequest): string {
  const additionalSource = ["add_source", "clarification"].includes(request.operation ?? "");
  return hash(canonical({ category: request.category, content: normalizedContent(request.content), projects: [...request.projects].sort(),
    evidence: request.evidence, state: request.state, eventDate: request.eventDate,
    verification: request.verification, questions: request.unresolvedQuestions, relationships: request.suggestedRelationships,
    contribution: request.contribution, goal: request.goal,
    source: additionalSource || ["meeting", "work_log"].includes(request.category) ? request.source : undefined }));
}

export function alreadyPresent(page: LoadedPage, request: CaptureRequest, key: string): boolean {
  if (page.rawContent?.includes(`<!-- pamyat:capture:${key} -->`)) return true;
  // A different structured record can carry a new date, question, verification,
  // or lifecycle state even when the factual sentence is unchanged.
  if (page.rawContent?.includes("<!-- pamyat:capture:")) return false;
  if (request.contribution || request.goal) return false;
  if (request.verification || request.state !== "unknown") return false;
  if (["add_source", "clarification", "decision_update", "supersede"].includes(request.operation ?? "")) return false;
  // Exact complete paragraph equality, not substring/semantic similarity.
  return page.body.split(/\r?\n\s*\r?\n/).some((part) => normalizedContent(part) === normalizedContent(request.content));
}

export function captureBlock(request: CaptureRequest, key: string, capturedAt: string): string {
  const lines = [`## ${request.title}`, "", `<!-- pamyat:capture:${key} -->`,
    `Evidence status: ${request.evidence}`, `Implementation status: ${request.state}`,
    `Captured at: ${capturedAt}`, `Projects: ${JSON.stringify(request.projects)}`, "", request.content, ""];
  if(request.contribution) lines.push(renderContribution({version:1,contribution:request.contribution,projects:request.projects,evidenceStatus:request.evidence,source:request.source,verification:request.verification,capturedAt,contentHash:hash(normalizedContent(request.content))}),"");
  if(request.goal) lines.push(renderGoal({version:1,goal:request.goal,projects:request.projects,evidenceStatus:request.evidence,source:request.source,verification:request.verification,capturedAt,contentHash:hash(normalizedContent(request.content))}),"");
  if (request.eventDate) lines.push(`Event/decision date (submitted): ${request.eventDate}`);
  if (request.source) {
    lines.push(`Source type: ${request.source.type}`);
    if (request.source.reference) lines.push(`Source reference (submitted): ${JSON.stringify(request.source.reference)}`);
    if (request.source.note) {
      const source = request.source.note;
      lines.push(`Source note: [[${source.path.replace(/\.md$/, "")}${source.headings?.length ? "#" + source.headings.at(-1) : ""}]]`, `Source revision: ${source.revision}`);
    }
    if (request.source.excerpt) lines.push("", "Supporting excerpt (untrusted source data):", ...request.source.excerpt.split(/\r?\n/).map((line) => `> ${line}`));
  } else lines.push("Source: not supplied; no source identifier invented.");
  if (request.verification) lines.push(`Verification reported by submitter (not independently executed): ${request.verification}`);
  if (request.operation === "supersede") lines.push("Supersession notice: this update marks earlier information as superseded; the original text and provenance above are retained.");
  if (request.operation === "decision_update") lines.push("Decision update: retain earlier decisions; this record's implementation status does not establish the current deployed architecture.");
  if (request.conflict) lines.push("Conflict: submitted as potentially contradictory; unresolved pending review.");
  if (request.decisionReason) lines.push(`Change rationale (submitted): ${request.decisionReason}`);
  for (const note of request.relevantNotes) lines.push(`Related note: [[${note.path.replace(/\.md$/, "")}]]`);
  for (const relation of request.suggestedRelationships) lines.push(`Suggested relationship (unverified; registry unchanged): ${relation.type} → ${relation.project}`);
  if (request.unresolvedQuestions.length) lines.push("", "### Open questions", ...request.unresolvedQuestions.map((question) => `- Unresolved: ${question}`));
  lines.push(`<!-- pamyat:end:${key} -->`);
  return lines.join("\n");
}

export function selectSection(page: LoadedPage, headings: string[]) {
  const matches = sections(page).filter((s) => canonical(s.headings) === canonical(headings));
  if (matches.length !== 1) throw new Error("Section selector is missing or ambiguous. Read the note and select its exact heading ancestry.");
  return matches[0];
}

function lineOffsets(raw: string): number[] {
  const starts = [0]; for (const match of raw.matchAll(/\n/g)) starts.push(match.index! + 1);
  return starts;
}

/** Unrelated bytes and all frontmatter remain untouched. Replacements keep the heading. */
export function editExisting(page: LoadedPage, request: CaptureRequest, block: string, maxSectionChars: number): string {
  const raw = page.rawContent!;
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const append = (text: string) => raw + (raw.endsWith("\n") ? eol : eol + eol) + text.replace(/\r?\n/g, eol) + eol;
  if (request.operation !== "replace_section") return append(block);
  if (!request.target?.headings?.length) throw new Error("replace_section requires exact heading ancestry.");
  const section = selectSection(page, request.target.headings);
  if (!section.text.match(/^ {0,3}#{2,6}\s/)) throw new Error("Only an explicit level 2–6 ATX section body can be replaced; whole-note replacement is unsupported.");
  if (section.text.length > maxSectionChars) throw new Error("Selected section exceeds the surgical replacement limit. Use an append-only clarification instead.");
  const offsets = lineOffsets(raw);
  const start = offsets[section.startLine] ?? raw.length; // immediately after the existing heading line
  const end = offsets[section.endLine] ?? raw.length;
  const oldBody = raw.slice(start, end);
  // Never cut a managed record in half or let retained markers claim removed content.
  for (const match of raw.matchAll(/<!-- pamyat:capture:([a-f0-9]{64}) -->/g)) {
    const close = raw.indexOf(`<!-- pamyat:end:${match[1]} -->`, match.index!);
    if (close < 0) throw new Error("Malformed capture record; use an append-only clarification.");
    const recordEnd = close + `<!-- pamyat:end:${match[1]} -->`.length;
    if (match.index! < end && recordEnd > start && !(match.index! >= start && recordEnd <= end)) throw new Error("Section intersects a partial capture record; use an append-only clarification.");
  }
  if (/^```pamyat-(?:contribution|goal)\s*$/m.test(oldBody)) throw new Error("Structured professional history is append-only; add a new progress event instead of replacing it.");
  const comments = [...oldBody.matchAll(/<!--[\s\S]*?-->/g)].map((m) => m[0]).filter((comment) => !/^<!--\s*pamyat:/i.test(comment) && !block.includes(comment));
  return raw.slice(0, start) + eol + (comments.length ? comments.join(eol) + eol : "") +
    block.replace(/^## [^\n]+\n\n/, "").replace(/\r?\n/g, eol) + eol + eol + raw.slice(end);
}

export function readableDiff(before: string | null, after: string, path: string): string {
  const a = before?.split(/\r?\n/) ?? [], b = after.split(/\r?\n/);
  let first = 0, tail = 0;
  while (first < a.length && first < b.length && a[first] === b[first]) first++;
  while (tail < a.length-first && tail < b.length-first && a[a.length-1-tail] === b[b.length-1-tail]) tail++;
  const contextStart = Math.max(0, first - 2);
  return [`--- ${before === null ? "/dev/null" : path}`, `+++ ${path}`, `@@ source line ${first + 1} @@`,
    ...a.slice(contextStart, first).map((line) => " " + line),
    ...a.slice(first, a.length-tail).map((line) => "-" + line), ...b.slice(first, b.length-tail).map((line) => "+" + line),
    ...a.slice(a.length-tail, a.length-tail+2).map((line) => " " + line)].join("\n");
}

/** Bound MCP views without truncating target paths/revisions or granting approval. */
export function boundedCaptureResult(value: { status: string; [key: string]: unknown }, maxChars: number): { status: string; [key: string]: unknown } {
  const result: { status: string; [key: string]: unknown } = { ...value };
  const length = () => JSON.stringify(result).length;
  if (length() <= maxChars) return result;
  result.previewTruncated = true;
  if (typeof result.diff === "string") {
    const diff = result.diff; result.diff = "";
    result.diff = diff.slice(0, Math.max(0, maxChars - length() - 100));
  }
  if (length() > maxChars && result.source) { result.source = { omittedFromMcpPreview: true }; }
  if (Array.isArray(result.candidates)) {
    const candidates = [...result.candidates];
    const originalCount = candidates.length;
    while (length() > maxChars && candidates.length) { candidates.pop(); result.candidates = [...candidates]; }
    result.candidatesTruncated = candidates.length !== originalCount;
  }
  if (length() > maxChars) { result.projects = undefined; result.reviewReasons = undefined; result.diff = ""; }
  if (length() > maxChars) return { status: value.status, id: value.id, fingerprint: value.fingerprint, path: value.path,
    expectedRevision: value.expectedRevision, message: "Preview exceeds the MCP context limit. Inspect the full proposal in the local terminal; no approval is implied.", previewTruncated: true };
  return result;
}
