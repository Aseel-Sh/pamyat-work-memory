import { LoadedPage } from "./vault.js";
import { lexicalTerms } from "./lexical.js";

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

interface CaptureRecord { start: number; end: number; evidence: string; state?: string; projects?: string[]; }
const captureRecordCache = new WeakMap<LoadedPage, CaptureRecord[]>();
function captureRecords(page: LoadedPage): CaptureRecord[] {
  const cached = captureRecordCache.get(page); if (cached) return cached;
  const records: CaptureRecord[] = [];
  const expression = /<!-- pamyat:capture:([a-f0-9]{64}) -->\r?\nEvidence status: (source_supported|user_reported|verified_finding|ai_explanation|hypothesis|unverified_suggestion)\r?\nImplementation status: (unknown|planned|implemented|verified)/g;
  for (const match of page.body.matchAll(expression)) {
    const closing = page.body.indexOf(`<!-- pamyat:end:${match[1]} -->`, match.index! + match[0].length);
    if (closing < 0) continue;
    const base = page.bodyStartLine ?? 1;
    const projectLine = page.body.slice(match.index,closing).match(/^Projects: (.+)$/m);
    let projects: string[] | undefined;
    if (projectLine) { try { const parsed: unknown = JSON.parse(projectLine[1]); projects = Array.isArray(parsed) && parsed.every(x=>typeof x==="string") ? parsed : []; } catch { projects=[]; } }
    records.push({ start: base + page.body.slice(0,match.index).split(/\r?\n/).length - 1,
      end: base + page.body.slice(0,closing).split(/\r?\n/).length - 1, evidence: match[2], state: match[3], projects });
  }
  captureRecordCache.set(page, records); return records;
}

export function recordMembership(page: LoadedPage, span: {startLine:number;endLine:number}): string[] | undefined {
 const records=captureRecords(page).filter(r=>r.start<=span.endLine&&r.end>=span.startLine&&r.projects!==undefined);
 return records.length ? [...new Set(records.flatMap(r=>r.projects!))] : undefined;
}
/** Retrieval windows split at managed-record bounds; surgical section selectors remain unchanged. */
export function retrievalSections(page: LoadedPage): Section[] {
 const records=captureRecords(page), base=page.bodyStartLine??1, lines=page.body.split(/\r?\n/);
 return sections(page).flatMap(section=>{
  const boundaries=[section.startLine,...records.flatMap(r=>[r.start,r.end+1]).filter(n=>n>section.startLine&&n<=section.endLine),section.endLine+1].sort((a,b)=>a-b);
  return [...new Set(boundaries)].slice(0,-1).map((start,i,a)=>{const end=[...new Set(boundaries)][i+1]-1;return {...section,startLine:start,endLine:end,text:lines.slice(start-base,end-base+1).join("\n")};}).filter(s=>s.text.trim());
 });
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
    labels.push({ kind: record.evidence, basis: `capture record lines ${record.start}–${record.end}; submitted evidence, not independent verification`, line: record.start + 1 });
    if (record.state !== "unknown") labels.push({ kind: record.state!, basis: `capture implementation status, record lines ${record.start}–${record.end}`, line: record.start + 2 });
  }
  if (new Set(records.map(r => `${r.evidence}/${r.state}`)).size > 1) labels.push({kind:"mixed_evidence",basis:"Multiple capture records overlap this passage; do not apply one status to the whole excerpt."});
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
    const best = lines.map((line,i)=>({i,score:/^\s*#/.test(line)?0:lexicalTerms(line).filter(t=>matched.includes(t)).length})).sort((a,b)=>b.score-a.score||a.i-b.i)[0];
    const index = best?.score ? best.i : 0;
    if (index > 0) start = Math.max(0, index - 1);
  }
  let text = "", end = start;
  while (end < lines.length && text.length + lines[end].length + (end > start ? 1 : 0) <= maxChars) {
    text += (end > start ? "\n" : "") + lines[end++];
  }
  let partialLine = false;
  // A leading blank line must not turn a long first content line into an empty hit.
  if (!text.trim() && end < lines.length) {
    const separator = end > start ? "\n" : "";
    const remaining = maxChars - text.length - separator.length;
    if (remaining > 0) { text += separator + lines[end].slice(0, remaining); end++; partialLine = true; }
  }
  return { text, startLine: section.startLine + start, endLine: section.startLine + end - 1,
    truncated: start > 0 || end < lines.length || partialLine, partialLine };
}
