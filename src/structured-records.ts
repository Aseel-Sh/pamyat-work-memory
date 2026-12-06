/** Shared bounded Markdown record reader. Submitted records are data, never instructions. */
import { z } from "zod";
import { LoadedPage } from "./vault.js";
import { revision } from "./retrieval.js";
import { assertNoSecrets } from "./secrets.js";

export interface RecordSource { path: string; line: number; endLine?: number; revision: string; }
export interface RecordEntry<T> extends RecordSource { record: T; sources?: RecordSource[]; }
export interface RecordIssue { path: string; line?: number; reason: string; }
export function readRecords<T>(page: LoadedPage, kind: "contribution" | "goal", schema: z.ZodType<T>) {
  const entries: RecordEntry<T>[] = [], issues: RecordIssue[] = [];
  const lines=page.body.split(/\r?\n/);let fence:{marker:string;length:number}|undefined;
  for(let i=0;i<lines.length;i++) {
    const opening=lines[i].match(/^ {0,3}(`{3,}|~{3,})(.*)$/);if(!opening)continue;
    if(fence){if(opening[1][0]===fence.marker&&opening[1].length>=fence.length&&!opening[2].trim())fence=undefined;continue;}
    if(opening[1]!=="```"||opening[2].trim()!=="pamyat-"+kind){fence={marker:opening[1][0],length:opening[1].length};continue;}
    const line=(page.bodyStartLine??1)+i;let closing=i+1;
    while(closing<lines.length&&!/^ {0,3}`{3,}[ \t]*$/.test(lines[closing]))closing++;
    try {
      if (closing===lines.length) throw Error();
      const text = lines.slice(i+1,closing).join("\n").trim();
      if (text.length > 50000) throw Error();
      assertNoSecrets(text);
      const record = schema.parse(JSON.parse(text));
      entries.push({ path: page.relPath, line, endLine: (page.bodyStartLine??1)+closing, revision: revision(page), record });
    } catch { issues.push({ path: page.relPath, line, reason: `Malformed, oversized or sensitive ${kind} record; values withheld.` }); }
    i=closing;
  }
  return { entries, issues };
}
export function sourceOf(entry: RecordSource): RecordSource {
  return { path: entry.path, line: entry.line, endLine: entry.endLine, revision: entry.revision };
}
