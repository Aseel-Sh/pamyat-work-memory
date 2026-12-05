// Modified for configured project vocabulary; upstream ranking is retained.
import { projectNames, resolveProject, Project } from "../config.js";
// Frozen b83064c search for evaluation only; never imported by the MCP server.
import { Vault, LoadedPage } from "./baseline-vault.js";
import { PageType, Status, Tier } from "../frontmatter.js";

export interface SearchFilters {
  query?: string;
  project?: string;
  type?: PageType;
  tier?: Tier;
  status?: Status;
  tag?: string;
  limit?: number;
}

export interface SearchHit {
  id: string;
  title: string;
  type: PageType;
  tier: Tier;
  status: Status;
  tags: string[];
  relPath: string;
  updated: string;
  score: number;
  snippet: string;
}

/**
 * Lightweight ranked search over frontmatter + body. Deliberately simple
 * (term frequency with field weighting) — the index is enough at personal
 * scale. A real search engine can replace this later behind the same tool.
 */
export function searchPages(pages: LoadedPage[], filters: SearchFilters, projects: Project[] = []): SearchHit[] {
  const selected = filters.project ? resolveProject(projects, filters.project) : undefined;
  if (filters.project && !selected) throw new Error(`Unknown project: ${filters.project}`);
  const queryProject = filters.query ? resolveProject(projects, filters.query) : undefined;
  const terms = (filters.query ?? "")
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const hits: SearchHit[] = [];
  for (const p of pages) {
    const fm = p.frontmatter;
    const vocabulary = [fm.title, fm.id, ...fm.aliases, ...fm.tags, p.body,
      ...(Array.isArray(fm.projects) ? fm.projects.map(String) : typeof fm.projects === "string" ? [fm.projects] : [])].join(" ");
    const mentions = (project: Project) => projectNames(project).some((name) => {
      const escaped = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`, "u").test(vocabulary.toLowerCase());
    });
    if (selected && !mentions(selected)) continue;
    if (filters.type && fm.type !== filters.type) continue;
    if (filters.tier && fm.tier !== filters.tier) continue;
    if (filters.status && fm.status !== filters.status) continue;
    if (filters.tag && !fm.tags.includes(filters.tag)) continue;

    let score = 0;
    const title = fm.title.toLowerCase();
    const aliases = fm.aliases.join(" ").toLowerCase();
    const tags = fm.tags.join(" ").toLowerCase();
    const body = p.body.toLowerCase();

    if (terms.length === 0) {
      // No query: filter-only listing, recency-ordered.
      score = 1;
    } else if (queryProject) {
      if (!mentions(queryProject)) continue;
      score = 10;
    } else {
      for (const term of terms) {
        if (title.includes(term)) score += 10;
        if (aliases.includes(term)) score += 6;
        if (tags.includes(term)) score += 4;
        if (fm.id.includes(term)) score += 5;
        const bodyHits = body.split(term).length - 1;
        score += Math.min(bodyHits, 5);
      }
      if (score === 0) continue;
    }

    hits.push({
      id: fm.id,
      title: fm.title,
      type: fm.type,
      tier: fm.tier,
      status: fm.status,
      tags: fm.tags,
      relPath: p.relPath,
      updated: fm.updated,
      score,
      snippet: makeSnippet(p.body, terms),
    });
  }

  hits.sort((a, b) => b.score - a.score || b.updated.localeCompare(a.updated));
  return hits.slice(0, filters.limit ?? 20);
}

function makeSnippet(body: string, terms: string[]): string {
  const flat = body.replace(/\s+/g, " ").trim();
  if (terms.length === 0) return flat.slice(0, 160);
  const lower = flat.toLowerCase();
  let idx = -1;
  for (const t of terms) {
    const i = lower.indexOf(t);
    if (i >= 0 && (idx === -1 || i < idx)) idx = i;
  }
  if (idx === -1) return flat.slice(0, 160);
  const start = Math.max(0, idx - 60);
  return (start > 0 ? "…" : "") + flat.slice(start, start + 160).trim() + "…";
}

export async function search(vault: Vault, filters: SearchFilters): Promise<SearchHit[]> {
  const pages = await vault.loadAll();
  return searchPages(pages, filters, vault.options.projects);
}
