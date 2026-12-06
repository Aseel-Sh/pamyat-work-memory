import { Project, projectNames } from "./config.js";
import { LoadedPage } from "./vault.js";
import { literalMatches, normalize } from "./text.js";
import { recordMembership } from "./passages.js";

export interface ProjectSelection {
  direct: string[]; related: string[];
  relationships: { from: string; type: string; target: string; depth: number }[];
  query: string; ambiguous: string[]; expansionTruncated: boolean;
}

export function selectProjects(registry: Project[], query: string, explicit: string[], includeRelated: boolean,
  depthLimit: number, projectLimit: number): ProjectSelection {
  const candidates = registry.flatMap((project) => projectNames(project).flatMap((name) =>
    literalMatches(query, name).map((range) => ({ ...range, project: project.id }))));
  // A longer configured name takes priority over its embedded shorter name.
  const mentions = candidates.filter((a) => !candidates.some((b) => b.end - b.start > a.end - a.start && b.start <= a.start && b.end >= a.end));
  const inferred = [...new Set(mentions.map((m) => m.project))];
  const resolve = (name: string) => {
    const matches = registry.filter((p) => projectNames(p).some((n) => normalize(n) === normalize(name)));
    if (!matches.length) throw new Error(`Unknown project: ${name}`);
    if (matches.length > 1) throw new Error(`Ambiguous project: ${name}`);
    return matches[0].id;
  };
  const direct = explicit.length ? [...new Set(explicit.map(resolve))] : inferred;
  const ambiguous = !explicit.length && inferred.length > 1 ? inferred : [];
  let cleaned = query;
  for (const m of [...mentions].sort((a,b) => b.start - a.start)) {
    // A quoted project name is an exact phrase constraint as well as a scope.
    if ((query.slice(0, m.start).match(/"/g)?.length ?? 0) % 2) continue;
    cleaned = cleaned.slice(0, m.start) + " ".repeat(m.end - m.start) + cleaned.slice(m.end);
  }
  const related: string[] = [], relationships: ProjectSelection["relationships"] = [];
  const visited = new Set(direct);
  let frontier = direct;
  let expansionTruncated = false;
  if (includeRelated) for (let depth = 1; depth <= depthLimit; depth++) {
    const next: string[] = [];
    for (const id of frontier) for (const edge of registry.find((p) => p.id === id)?.relationships ?? []) {
      if (visited.has(edge.target)) continue;
      if (related.length >= projectLimit) { expansionTruncated = true; continue; }
      visited.add(edge.target); related.push(edge.target); next.push(edge.target);
      relationships.push({ from: id, type: edge.type, target: edge.target, depth });
    }
    frontier = next;
  }
  if (includeRelated && frontier.some((id) => registry.find((p) => p.id === id)?.relationships.some((e) => !visited.has(e.target)))) expansionTruncated = true;
  return { direct, related, relationships, query: cleaned, ambiguous, expansionTruncated };
}

export interface ProjectMatch { id: string; match: "direct" | "related"; basis: "metadata" | "folder" | "record" | "title" | "section" | "body"; }
export function matchProjects(page: LoadedPage, section: string, registry: Project[], selection: ProjectSelection, span?: {startLine:number;endLine:number}): ProjectMatch[] {
 const metadata=page.rawMetadata??page.frontmatter;
 const declared=Array.isArray(metadata.projects)?metadata.projects.map(String):typeof metadata.projects==="string"?[metadata.projects]:[];
 const resolve=(names:string[])=>registry.filter(p=>names.some(d=>projectNames(p).some(n=>normalize(n)===normalize(d)))).map(p=>p.id);
 const mentions=(text:string)=>{
  const ranges=registry.flatMap(p=>projectNames(p).flatMap(n=>literalMatches(text,n).map(r=>({...r,id:p.id}))));
  return [...new Set(ranges.filter(a=>!ranges.some(b=>b.end-b.start>a.end-a.start&&b.start<=a.start&&b.end>=a.end)).map(r=>r.id))];
 };
 const record=span?recordMembership(page,span):undefined;
 const folders=registry.filter(p=>p.folders?.some(f=>normalize(page.relPath).startsWith(normalize(f)+"/"))).map(p=>p.id);
 let ids:string[], basis:ProjectMatch["basis"];
 if(record!==undefined){ids=resolve(record);basis="record";}
 else if(declared.length){ids=resolve(declared);basis="metadata";}
 else if(folders.length){ids=folders;basis="folder";}
 else { const title=mentions([page.frontmatter.title,page.id,...page.frontmatter.aliases].join(" "));
  if(title.length){ids=title;basis="title";}
  else {const local=mentions(section);if(local.length===1){ids=local;basis="section";}
   else {const body=section===page.body?local:mentions(page.body);ids=body.length===1?body:[];basis="body";}}
 }
 return [...selection.direct,...selection.related].filter(id=>ids.includes(id)).map(id=>({id,match:selection.direct.includes(id)?"direct":"related",basis}));
}
