// Modified to preserve existing folders and reject ambiguous mutations; see docs/AUDIT.md.
import path from "node:path";
import { Vault, LoadedPage } from "./vault.js";

/**
 * Match Obsidian wikilinks: [[target]], [[target|alias]], [[target#heading]].
 * Captures the target (before any | or #). Ignores embeds' leading ! by
 * matching the [[...]] regardless.
 */
const WIKILINK_RE = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;

/** Strip fenced (```) and inline (`) code so example links aren't counted. */
function stripCode(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/~~~[\s\S]*?~~~/g, "")
    .replace(/`[^`\n]*`/g, "");
}

/** Extract the set of link targets (by slug/title) referenced in a body. */
export function extractLinks(text: string): string[] {
  const out = new Set<string>();
  for (const m of stripCode(text).matchAll(WIKILINK_RE)) {
    const target = m[1].trim();
    // Targets may be "slug" or "folder/slug" — normalize to the final segment.
    const slug = target.split("/").pop()!.trim();
    if (slug) out.add(slug);
  }
  return [...out];
}

export interface Backlink {
  from: string; // page id
  relPath: string;
}

/** All pages that link to `targetId`. */
export function backlinksTo(targetId: string, pages: LoadedPage[]): Backlink[] {
  const out: Backlink[] = [];
  for (const p of pages) {
    const links = extractLinks(`${p.body}\n${(p.frontmatter.sources ?? []).join("\n")}`);
    if (links.includes(targetId)) out.push({ from: p.frontmatter.id, relPath: p.relPath });
  }
  return out;
}

/**
 * Rename a page's slug and rewrite every inbound wikilink so nothing orphans.
 * Returns the list of pages whose body was rewritten.
 */
export async function renamePage(
  vault: Vault,
  fromId: string,
  toId: string
): Promise<{ rewritten: string[]; movedTo: string }> {
  vault.assertWritable();
  const page = await vault.load(fromId);
  if (!page) throw new Error(`No page with id "${fromId}".`);
  if (await vault.findById(toId)) {
    throw new Error(`A page with id "${toId}" already exists.`);
  }

  const all = await vault.loadAll();
  if (new Set(all.map((p) => p.id)).size !== all.length) {
    throw new Error("Rename requires unique filenames across the vault; duplicate basenames make link rewriting ambiguous.");
  }

  // 1. Write the renamed page (new id + filename), then delete the old file.
  const newRelPath = path.posix.join(path.posix.dirname(page.relPath), `${toId}.md`);
  await vault.writePage({
    frontmatter: { ...page.frontmatter, id: toId },
    body: page.body,
    relPath: newRelPath,
  });
  await vault.deletePage(fromId);

  // 2. Rewrite inbound links across all other pages.
  const rewritten: string[] = [];
  const re = new RegExp(
    `(\\[\\[)${escapeRegExp(fromId)}((?:#[^\\]|]+)?(?:\\|[^\\]]+)?\\]\\])`,
    "g"
  );
  const relRe = new RegExp(
    `(\\[\\[(?:[^\\]|#]*/)?)${escapeRegExp(fromId)}((?:#[^\\]|]+)?(?:\\|[^\\]]+)?\\]\\])`,
    "g"
  );
  for (const p of all) {
    if (p.frontmatter.id === fromId) continue;
    const newBody = p.body.replace(relRe, `$1${toId}$2`).replace(re, `$1${toId}$2`);
    const newSources = (p.frontmatter.sources ?? []).map((s) =>
      s.replace(relRe, `$1${toId}$2`).replace(re, `$1${toId}$2`)
    );
    if (newBody !== p.body || newSources.join("\n") !== (p.frontmatter.sources ?? []).join("\n")) {
      await vault.writePage({
        frontmatter: { ...p.frontmatter, sources: newSources },
        body: newBody,
        relPath: p.relPath,
      });
      rewritten.push(p.frontmatter.id);
    }
  }

  return { rewritten, movedTo: newRelPath };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
