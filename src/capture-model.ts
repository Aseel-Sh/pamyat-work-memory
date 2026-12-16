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
const captureFields = z.object({
  requestId: z.string().min(1).max(200).optional(),
  format: z.enum(["standard", "vault_native"]).optional(),
  title: z.string().trim().min(1).max(200).refine((s) => !/[\r\n]/.test(s)),
  content: z.string().max(50000), category: z.string().regex(/^[a-z][a-z0-9_]{0,49}$/),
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
  operation: z.enum(["create", "append_section", "replace_section", "replace_text", "add_source", "add_link", "decision_update", "supersede", "add_question", "clarification", "none"]).optional(),
  target: z.object({ path: z.string().min(1).max(500), revision: z.string().regex(HASH).optional(),
    headings: z.array(z.string().min(1).max(200)).max(6).optional(),
    text: z.string().max(12000).refine(value => !!value.trim()).optional() }).strict().optional(),
  decisionReason: z.string().min(10).max(2000).optional(),
  conflict: z.boolean().default(false),
  contribution: contributionSchema.optional(),
  goal: goalSchema.optional(),
}).strict();
export const captureSchema = captureFields.refine(request => request.operation === "replace_text"
  ? !!request.target?.text && !request.target.headings?.length
  : !!request.content.trim() && request.target?.text === undefined);
export type CaptureRequest = z.infer<typeof captureSchema>;
export type Operation = NonNullable<CaptureRequest["operation"]>;

const directOperations = z.enum(["create", "append_section", "replace_section", "replace_text"]);
export const directCaptureSchema = captureFields.pick({
  requestId: true, title: true, content: true, category: true, projects: true, source: true, eventDate: true,
  evidence: true, state: true, verification: true, relevantNotes: true, decisionReason: true,
}).extend({
  content: captureFields.shape.content.describe("Vault-style Markdown to save. For replace_text, supply the replacement lines or an empty string to delete the matched lines."),
  category: captureFields.shape.category.describe("Engineering category, e.g. architecture, concept, workflow, troubleshooting, question, project."),
  operation: directOperations,
  target: captureFields.shape.target.unwrap().describe("Exact vault-relative .md path. Existing notes require a current revision. replace_section requires exact headings. replace_text requires target.text, a unique excerpt of complete original Markdown lines."),
});

export function isDirectEdit(operation: CaptureRequest["operation"]): boolean {
  return operation === "replace_section" || operation === "replace_text";
}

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
  if (request.format === "vault_native" && request.operation === "append_section" &&
      page.relPath === request.target?.path && !request.contribution && !request.goal) {
    const text = request.target.headings?.length ? selectSection(page, request.target.headings).text : page.body;
    const lines = (value: string) => "\n" + value.replace(/\r\n/g, "\n").trimEnd() + "\n";
    if (lines(text).includes(lines(request.content))) return true;
  }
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
  if (matches.length !== 1) throw new EditSelectionError("Section selector is missing or ambiguous. Read the note and select its exact heading ancestry.");
  return matches[0];
}

function lineOffsets(raw: string): number[] {
  const starts = [0]; for (const match of raw.matchAll(/\n/g)) starts.push(match.index! + 1);
  return starts;
}

export class EditSelectionError extends Error {}

function replaceText(page: LoadedPage, request: CaptureRequest, maxSectionChars: number): string {
  const raw = page.rawContent!;
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const excerpt = request.target!.text!.replace(/\r?\n$/, "").replace(/\r?\n/g, eol);
  if (excerpt.length > maxSectionChars) throw new EditSelectionError("The selected text exceeds the surgical edit limit.");
  const lineBreakAt = (offset: number) => raw.startsWith("\r\n", offset) ? 2 : raw[offset] === "\n" ? 1 : 0;
  const noteBody = raw.length - page.body.length;
  let start = -1;
  for (let index = raw.indexOf(excerpt, noteBody); index >= 0; index = raw.indexOf(excerpt, index + 1)) {
    const end = index + excerpt.length;
    if ((index !== noteBody && raw[index - 1] !== "\n") || (end !== raw.length && !lineBreakAt(end))) continue;
    if (start !== -1) throw new EditSelectionError("Target text is ambiguous. Select a unique excerpt of complete Markdown lines.");
    start = index;
  }
  if (start === -1) throw new EditSelectionError("Target text was not found as complete lines in the note body. Read the current Markdown and copy an exact excerpt.");
  const end = start + excerpt.length;
  const replacement = request.content.replace(/\r?\n$/, "").replace(/\r?\n/g, eol);
  if (replacement === excerpt) return raw;

  let before = raw.slice(0, start);
  let after = raw.slice(end + (replacement ? 0 : lineBreakAt(end)));
  for (const match of raw.matchAll(/<!-- pamyat:capture:([a-f0-9]{64}) -->/g)) {
    const ending = `<!-- pamyat:end:${match[1]} -->`;
    const close = raw.indexOf(ending, match.index! + match[0].length);
    if (close < 0) throw new EditSelectionError("A malformed capture record prevents targeted editing.");
    const commentLine = `%%${eol}`;
    const headerStart = match.index! - commentLine.length;
    const nativeOpening = headerStart >= noteBody && raw.startsWith(commentLine, headerStart) &&
      (headerStart === noteBody || raw[headerStart - 1] === "\n");
    if ((nativeOpening ? headerStart : match.index!) >= end || close + ending.length <= start) continue;

    // An edit inside a native capture retires that record's source attribution.
    // Retain its surrounding visible Markdown. The signed before-image keeps the old evidence.
    const headerEnd = raw.indexOf(`${eol}${commentLine}${eol}`, match.index!);
    const bodyStart = headerEnd + eol.length * 2 + commentLine.length;
    const closingComment = close - commentLine.length;
    const tailBoundary = raw.lastIndexOf(`${eol}${commentLine}`, closingComment - eol.length - 1);
    const tailStart = tailBoundary + eol.length;
    if (!nativeOpening || headerEnd < 0 ||
      !raw.startsWith(commentLine, closingComment) || tailBoundary < bodyStart || start < bodyStart || end > tailStart) {
      throw new EditSelectionError("Target crosses protected capture metadata. Select lines wholly inside the visible text of a vault-native record, or replace a complete section.");
    }
    before = raw.slice(0, headerStart) + raw.slice(bodyStart, start);
    after = raw.slice(end + (replacement ? 0 : lineBreakAt(end)), tailStart) + raw.slice(close + ending.length);
  }
  return before + replacement + after;
}

/** Unrelated bytes and all frontmatter remain untouched. Replacements keep the heading. */
export function editExisting(page: LoadedPage, request: CaptureRequest, block: string, maxSectionChars: number): string {
  if (request.operation === "replace_text") return replaceText(page, request, maxSectionChars);
  const raw = page.rawContent!;
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const append = (text: string) => raw + (raw.endsWith("\n") ? eol : eol + eol) + text.replace(/\r?\n/g, eol) + eol;
  if (request.operation !== "replace_section") {
    if (request.format !== "vault_native" || !request.target?.headings?.length) return append(block);
    const section = selectSection(page, request.target.headings);
    const offset = lineOffsets(raw)[section.endLine] ?? raw.length;
    for (const match of raw.matchAll(/<!-- pamyat:capture:([a-f0-9]{64}) -->/g)) {
      const ending = `<!-- pamyat:end:${match[1]} -->`;
      const close = raw.indexOf(ending, match.index!);
      if (close < 0 || match.index! < offset && close + ending.length > offset) throw new EditSelectionError("Insertion intersects a managed record; select an unambiguous complete section or append at note end.");
    }
    return raw.slice(0,offset) + eol + block.replace(/\r?\n/g,eol) + eol + raw.slice(offset);
  }
  if (!request.target?.headings?.length) throw new EditSelectionError("replace_section requires exact heading ancestry.");
  const section = selectSection(page, request.target.headings);
  if (!section.text.match(/^ {0,3}#{2,6}\s/)) throw new EditSelectionError("Only an explicit level 2–6 ATX section body can be replaced; whole-note replacement is unsupported.");
  if (section.text.length > maxSectionChars) throw new EditSelectionError("Selected section exceeds the surgical replacement limit. Use an append-only clarification instead.");
  const offsets = lineOffsets(raw);
  const start = offsets[section.startLine] ?? raw.length; // immediately after the existing heading line
  const end = offsets[section.endLine] ?? raw.length;
  const oldBody = raw.slice(start, end);
  // Never cut a managed record in half or let retained markers claim removed content.
  for (const match of raw.matchAll(/<!-- pamyat:capture:([a-f0-9]{64}) -->/g)) {
    const close = raw.indexOf(`<!-- pamyat:end:${match[1]} -->`, match.index!);
    if (close < 0) throw new EditSelectionError("Malformed capture record; use an append-only clarification.");
    const recordEnd = close + `<!-- pamyat:end:${match[1]} -->`.length;
    if (match.index! < end && recordEnd > start && !(match.index! >= start && recordEnd <= end)) throw new EditSelectionError("Section intersects a partial capture record; use an append-only clarification.");
  }
  if (/^```pamyat-(?:contribution|goal)\s*$/m.test(oldBody)) throw new EditSelectionError("Structured professional history is append-only; add a new progress event instead of replacing it.");
  const comments = [...oldBody.matchAll(/<!--[\s\S]*?-->/g)].map((m) => m[0]).filter((comment) => !/^<!--\s*pamyat:/i.test(comment) && !block.includes(comment));
  return raw.slice(0, start) + eol + (comments.length ? comments.join(eol) + eol : "") +
    (request.format === "vault_native" ? block : block.replace(/^## [^\n]+\n\n/, "")).replace(/\r?\n/g, eol) + eol + eol + raw.slice(end);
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
