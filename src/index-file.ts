// Modified to honor the configured bookkeeping path; see docs/AUDIT.md.
import { Vault, LoadedPage } from "./vault.js";
import { PageType, TYPES } from "./frontmatter.js";

/** First non-empty, non-heading line of the body — used as the catalog blurb. */
function oneLineSummary(body: string): string {
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) continue;
    if (line.startsWith("---")) continue;
    return line.replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|([^\]]+))?\]\]/g, (_m, t, a) => a || t)
      .replace(/[*_`]/g, "")
      .slice(0, 120);
  }
  return "";
}

const SECTION_ORDER: PageType[] = [
  "profile",
  "schema",
  "synthesis",
  "entity",
  "concept",
  "source",
  "journal",
];

const SECTION_TITLES: Record<string, string> = {
  profile: "Core — Profile",
  schema: "Core — Schema",
  synthesis: "Syntheses",
  entity: "Entities",
  concept: "Concepts",
  source: "Sources",
  journal: "Journal",
};

/**
 * Rebuild index.md from a full scan of the vault. Regenerating from truth on
 * every write means the catalog can never drift out of sync with the pages.
 */
export async function rebuildIndex(vault: Vault, pages?: LoadedPage[]): Promise<void> {
  const all = pages ?? (await vault.loadAll());

  const byType = new Map<PageType, LoadedPage[]>();
  for (const t of TYPES) byType.set(t, []);
  for (const p of all) {
    const list = byType.get(p.frontmatter.type) ?? byType.get("concept")!;
    list.push(p);
  }

  const lines: string[] = [
    "---",
    "id: index",
    "title: Index",
    "type: index",
    "tier: core",
    "---",
    "",
    "# Index",
    "",
    `_${all.length} pages. Auto-generated — do not edit by hand; rebuilt on every write._`,
    "",
  ];

  for (const type of SECTION_ORDER) {
    const list = (byType.get(type) ?? []).slice().sort((a, b) =>
      a.frontmatter.title.localeCompare(b.frontmatter.title)
    );
    if (list.length === 0) continue;
    lines.push(`## ${SECTION_TITLES[type] ?? type}`, "");
    for (const p of list) {
      const fm = p.frontmatter;
      const summary = oneLineSummary(p.body);
      const meta = `${fm.status} · ${fm.updated}`;
      lines.push(
        `- [[${fm.id}|${fm.title}]] — ${summary || "_(no summary)_"} _(${meta})_`
      );
    }
    lines.push("");
  }

  await vault.writeRawFile(vault.indexPath, lines.join("\n").trimEnd() + "\n");
}
