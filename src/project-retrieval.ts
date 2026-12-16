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
  depthLimit: number, projectLimit: number, includeConsumers = false): ProjectSelection {
  const candidates = registry.flatMap((project) => projectNames(project).flatMap((name) =>
    literalMatches(query, name).map((range) => ({ ...range, project: project.id }))));
  // A longer configured name takes priority over its embedded shorter name.
  const mentions = candidates.filter((a) => !candidates.some((b) => b.end - b.start > a.end - a.start && b.start <= a.start && b.end >= a.end));
  const inferred = [...new Set(mentions.map((m) => m.project))];
  const resolve = (name: string) => {
    const matches = registry.filter((p) => projectNames(p).some((n) => normalize(n) === normalize(name)));
    if (!matches.length) throw new Error(`Unknown project: ${name}. List projects for configured names. For an unscoped search, omit project/projects and includeRelated and put the name in query.`);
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
  const edges = !includeRelated ? [] : registry.flatMap(project => project.relationships.map(edge => ({from: project.id, ...edge})));
  function neighbors(id: string) {
    return edges.filter(edge => edge.from === id || includeConsumers && edge.target === id);
  }
  if (includeRelated) for (let depth = 1; depth <= depthLimit; depth++) {
    const next: string[] = [];
    for (const id of frontier) for (const edge of neighbors(id)) {
      const neighbor = edge.from === id ? edge.target : edge.from;
      if (visited.has(neighbor)) continue;
      if (related.length >= projectLimit) { expansionTruncated = true; continue; }
      visited.add(neighbor); related.push(neighbor); next.push(neighbor);
      relationships.push({ ...edge, depth });
    }
    frontier = next;
  }
  if (includeRelated && frontier.some(id => neighbors(id).some(edge => !visited.has(edge.from) || !visited.has(edge.target)))) expansionTruncated = true;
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
