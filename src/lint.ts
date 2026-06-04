import { Vault, LoadedPage } from "./vault.js";
import { extractLinks } from "./links.js";
import { today } from "./frontmatter.js";

export interface LintFinding {
  kind:
    | "broken-link"
    | "orphan"
    | "stale-stub"
    | "missing-page"
    | "duplicate-title"
    | "promotable"
    | "untitled";
  page?: string;
  detail: string;
}

export interface LintReport {
  pageCount: number;
  findings: LintFinding[];
  /** Consolidation suggestions — reviewed, never auto-applied. */
  suggestions: string[];
}

const STALE_DAYS = 30;

function daysSince(dateStr: string): number {
  const then = Date.parse(dateStr);
  if (Number.isNaN(then)) return 0;
  return Math.floor((Date.parse(today()) - then) / 86_400_000);
}

/**
 * Health-check the vault and surface consolidation opportunities. Read-only:
 * promotion between tiers is always a reviewed step, never silent.
 */
export async function lint(vault: Vault): Promise<LintReport> {
  const pages = await vault.loadAll();
  const byId = new Map<string, LoadedPage>();
  const titleCounts = new Map<string, string[]>();
  for (const p of pages) {
    byId.set(p.frontmatter.id, p);
    const key = p.frontmatter.title.toLowerCase();
    titleCounts.set(key, [...(titleCounts.get(key) ?? []), p.frontmatter.id]);
  }

  const findings: LintFinding[] = [];
  const inboundCount = new Map<string, number>();
  const referenced = new Set<string>();

  for (const p of pages) {
    const links = extractLinks(`${p.body}\n${p.frontmatter.sources.join("\n")}`);
    for (const target of links) {
      referenced.add(target);
      if (byId.has(target)) {
        inboundCount.set(target, (inboundCount.get(target) ?? 0) + 1);
      } else if (!target.startsWith("raw/") && !p.frontmatter.sources.join(" ").includes(target)) {
        findings.push({
          kind: "broken-link",
          page: p.frontmatter.id,
          detail: `links to [[${target}]], which has no page.`,
        });
      }
    }
  }

  for (const p of pages) {
    const fm = p.frontmatter;

    if (fm.title === fm.id || !fm.title.trim()) {
      findings.push({ kind: "untitled", page: fm.id, detail: "has no human title." });
    }

    const isCore = fm.tier === "core";
    const inbound = inboundCount.get(fm.id) ?? 0;
    if (!isCore && inbound === 0 && fm.type !== "journal") {
      findings.push({
        kind: "orphan",
        page: fm.id,
        detail: "no inbound links — consider linking it from a related page.",
      });
    }

    if (fm.status === "stub" && daysSince(fm.updated) > STALE_DAYS) {
      findings.push({
        kind: "stale-stub",
        page: fm.id,
        detail: `stub untouched for ${daysSince(fm.updated)} days — flesh out, merge, or drop.`,
      });
    }

    if (fm.status === "active" && inbound >= 3) {
      findings.push({
        kind: "promotable",
        page: fm.id,
        detail: `well-connected (${inbound} inbound links) — candidate to promote to "stable".`,
      });
    }
  }

  for (const [title, ids] of titleCounts) {
    if (ids.length > 1) {
      findings.push({
        kind: "duplicate-title",
        detail: `${ids.length} pages share the title "${title}": ${ids.join(", ")} — consider merging.`,
      });
    }
  }

  const suggestions: string[] = [];
  const stubs = pages.filter((p) => p.frontmatter.status === "stub");
  if (stubs.length) {
    suggestions.push(
      `${stubs.length} stub page(s) await fleshing out: ${stubs
        .slice(0, 8)
        .map((p) => p.frontmatter.id)
        .join(", ")}.`
    );
  }
  const journalCount = pages.filter((p) => p.frontmatter.tier === "episodic").length;
  if (journalCount >= 5) {
    suggestions.push(
      `${journalCount} episodic entries — review for durable facts to promote into entity/concept pages.`
    );
  }
  const mentioned = [...referenced].filter((t) => !byId.has(t) && !t.startsWith("raw/"));
  if (mentioned.length) {
    suggestions.push(
      `Concepts referenced but lacking their own page: ${[...new Set(mentioned)]
        .slice(0, 8)
        .join(", ")}.`
    );
  }

  return { pageCount: pages.length, findings, suggestions };
}
