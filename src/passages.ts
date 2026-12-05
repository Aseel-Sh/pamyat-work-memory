import { LoadedPage } from "./vault.js";

export interface Section { headings: string[]; startLine: number; endLine: number; text: string; }

/** Nonoverlapping heading sections, preserving nested context and source line numbers. */
export function sections(page: LoadedPage): Section[] {
  const lines = page.body.split(/\r?\n/);
  const result: Section[] = [];
  const stack: { level: number; title: string }[] = [];
  let start = 0, fence: { marker: string; length: number } | undefined;
  const emit = (end: number) => {
    const text = lines.slice(start, end).join("\n");
    if (text.trim()) result.push({ headings: stack.map((h) => h.title), startLine: (page.bodyStartLine ?? 1) + start,
      endLine: (page.bodyStartLine ?? 1) + end - 1, text });
  };
  for (let i = 0; i < lines.length; i++) {
    const fenced = lines[i].match(/^ {0,3}(`{3,}|~{3,})/);
    if (fenced) {
      if (!fence) fence = { marker: fenced[1][0], length: fenced[1].length };
      else if (fenced[1][0] === fence.marker && fenced[1].length >= fence.length && /^ {0,3}(`+|~+)\s*$/.test(lines[i])) fence = undefined;
      continue;
    }
    if (fence) continue;
    const atx = lines[i].match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    const setext = i + 1 < lines.length && lines[i].trim() && lines[i+1].match(/^ {0,3}(=+|-+)\s*$/);
    if (!atx && !setext) continue;
    const level = atx ? atx[1].length : setext && setext[1][0] === "=" ? 1 : 2;
    emit(i);
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    stack.push({ level, title: atx ? atx[2] : lines[i].trim() });
    start = i;
    if (!atx) i++;
  }
  emit(lines.length);
  return result;
}

export interface EvidenceLabel { kind: string; basis: string; line?: number; }
const LABELS: Record<string, string> = {
  confirmed: "confirmed", facts: "confirmed", "confirmed facts": "confirmed", decision: "decision", decisions: "decision",
  hypothesis: "hypothesis", hypotheses: "hypothesis", assumption: "assumption", assumptions: "assumption",
  unresolved: "unresolved", "open questions": "unresolved", "unresolved questions": "unresolved",
  planned: "planned", "planned work": "planned", completed: "completed", "completed work": "completed",
  superseded: "superseded", outdated: "outdated", conflict: "potential_conflict",
};

interface CaptureRecord { start: number; end: number; evidence: string; state?: string; }
const captureRecordCache = new WeakMap<LoadedPage, CaptureRecord[]>();
function captureRecords(page: LoadedPage): CaptureRecord[] {
  const cached = captureRecordCache.get(page); if (cached) return cached;
  const records: CaptureRecord[] = [];
  const expression = /<!-- pamyat:capture:([a-f0-9]{64}) -->\r?\nEvidence status: (source_supported|user_reported|verified_finding|ai_explanation|hypothesis|unverified_suggestion)\r?\nImplementation status: (unknown|planned|implemented|verified)/g;
  for (const match of page.body.matchAll(expression)) {
    const closing = page.body.indexOf(`<!-- pamyat:end:${match[1]} -->`, match.index! + match[0].length);
    if (closing < 0) continue;
    const base = page.bodyStartLine ?? 1;
    records.push({ start: base + page.body.slice(0,match.index).split(/\r?\n/).length - 1,
      end: base + page.body.slice(0,closing).split(/\r?\n/).length - 1, evidence: match[2], state: match[3] });
  }
  captureRecordCache.set(page, records); return records;
}

export function evidence(page: LoadedPage, section: Section): EvidenceLabel[] {
  const labels: EvidenceLabel[] = [];
  const records = captureRecords(page).filter((record) => record.start <= section.endLine && record.end >= section.startLine);
  for (const heading of section.headings) {
    const kind = LABELS[heading.trim().toLowerCase()];
    if (kind) labels.push({ kind, basis: `heading: ${heading}` });
  }
  section.text.split("\n").forEach((line, i) => {
    const match = line.match(/^\s*(?:[-*]\s+)?(Confirmed|Decision|Hypothesis|Assumption|Unresolved|Planned|Completed|Superseded|Outdated|Conflict)\s*:/i);
    if (match) labels.push({ kind: LABELS[match[1].toLowerCase()], basis: `explicit ${match[1]}: label`, line: section.startLine + i });
    const capture = line.match(/^Evidence status: (source_supported|user_reported|verified_finding|ai_explanation|hypothesis|unverified_suggestion)$/);
    if (capture && !records.length) labels.push({ kind: capture[1], basis: "explicit submitted capture evidence status; not independently verified", line: section.startLine + i });
    const state = line.match(/^Implementation status: (planned|implemented|verified)$/);
    if (state && !records.length) labels.push({ kind: state[1], basis: "explicit submitted implementation status", line: section.startLine + i });
    if (line.startsWith("Supersession notice:")) labels.push({ kind: "superseded", basis: "explicit reviewed supersession notice; earlier record retained", line: section.startLine + i });
  });
  const metadata = page.rawMetadata ?? {};
  for (const label of Array.isArray(metadata.evidence) ? metadata.evidence : [metadata.evidence]) {
    if (typeof label === "string" && LABELS[label.toLowerCase()]) labels.push({ kind: LABELS[label.toLowerCase()], basis: "frontmatter.evidence" });
  }
  for (const field of ["status", "type"]) {
    const value = metadata[field];
    if (typeof value === "string" && LABELS[value.toLowerCase()]) labels.push({ kind: LABELS[value.toLowerCase()], basis: `frontmatter.${field}` });
  }
  if (metadata.superseded_by) labels.push({ kind: "superseded", basis: "frontmatter.superseded_by" });
  if (metadata.conflict_key || metadata.conflicts_with) labels.push({ kind: "potential_conflict", basis: metadata.conflict_key ? "frontmatter.conflict_key" : "frontmatter.conflicts_with" });
  for (const record of records) {
    labels.push({ kind: record.evidence, basis: "enclosing structured capture record; submitted evidence, not independent verification", line: record.start + 1 });
    if (record.state !== "unknown") labels.push({ kind: record.state!, basis: "enclosing capture implementation status", line: record.start + 2 });
  }
  const uncertain = records.some((record) => ["ai_explanation", "hypothesis", "unverified_suggestion"].includes(record.evidence));
  return labels.filter((label) => !(records.length && label.kind === "confirmed") && !(uncertain && label.kind === "decision"))
    .filter((a, i, all) => all.findIndex((b) => b.kind === a.kind && b.basis === a.basis) === i);
}

export function availableDates(page: LoadedPage, section: Section) {
  const dates: { value: string; basis: string; line?: number }[] = [];
  for (const key of ["date", "decision_date", "created", "updated"]) {
    const value = page.rawMetadata?.[key];
    const string = value instanceof Date ? value.toISOString().slice(0,10) : typeof value === "string" ? value : "";
    if (string) dates.push({ value: string, basis: `frontmatter.${key}` });
  }
  for (const match of page.relPath.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)) dates.push({ value: match[0], basis: "filename (not a verified event date)" });
  section.text.split("\n").forEach((line, i) => {
    for (const match of line.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)) dates.push({ value: match[0], basis: "passage text (not a verified event date)", line: section.startLine + i });
  });
  return dates.slice(0, 12);
}

/** Window around the first useful paragraph, keeping adjacent lines and lists. */
export function excerpt(section: Section, matched: string[], maxChars: number) {
  const lines = section.text.split("\n");
  let start = 0;
  if (section.text.length > maxChars) {
    const index = lines.findIndex((line) => matched.some((term) => line.toLowerCase().includes(term)) && !/^\s*#/.test(line));
    if (index > 0) start = Math.max(0, index - 1);
  }
  let text = "", end = start;
  while (end < lines.length && text.length + lines[end].length + (text ? 1 : 0) <= maxChars) {
    text += (text ? "\n" : "") + lines[end++];
  }
  let partialLine = false;
  if (!text && lines[start]) { text = lines[start].slice(0, maxChars); end = start + 1; partialLine = true; }
  return { text, startLine: section.startLine + start, endLine: section.startLine + end - 1,
    truncated: start > 0 || end < lines.length || partialLine, partialLine };
}
