// Modified to reject executable frontmatter engines; see docs/AUDIT.md.
import matter from "gray-matter";

/** The four memory tiers. See PLAN.md → "Tiered memory". */
export const TIERS = ["core", "semantic", "episodic"] as const;
export type Tier = (typeof TIERS)[number];

/** Page kinds. `type` drives which body template/sections apply. */
export const TYPES = [
  "entity",
  "concept",
  "synthesis",
  "source",
  "journal",
  "index",
  "log",
  "profile",
  "schema",
] as const;
export type PageType = (typeof TYPES)[number];

/** Maturity lifecycle — drives consolidation + lint. */
export const STATUSES = ["stub", "active", "stable"] as const;
export type Status = (typeof STATUSES)[number];

export interface Frontmatter {
  /** Stable kebab-case slug == filename. The durable identity; rarely changes. */
  id: string;
  /** Human-readable display name; the body H1 should match this. */
  title: string;
  type: PageType;
  tier: Tier;
  status: Status;
  tags: string[];
  aliases: string[];
  /** Provenance: wikilinks back to raw sources, e.g. "[[raw/paper-x]]". */
  sources: string[];
  created: string; // YYYY-MM-DD
  updated: string; // YYYY-MM-DD
  /** Any extra user/domain fields are preserved verbatim. */
  [key: string]: unknown;
}

export interface ParsedPage {
  frontmatter: Frontmatter;
  body: string;
  /** Original metadata only: never present generated dates as evidence. */
  rawMetadata?: Record<string, unknown>;
  bodyStartLine?: number;
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Normalize a free-form string into a stable kebab-case slug. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled";
}

function asStringArray(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map((v) => String(v));
  return [String(value)];
}

/**
 * Parse raw markdown into validated frontmatter + body. Missing/loose fields
 * are coerced to sensible defaults so the vault never hard-fails on a
 * hand-edited page — lint surfaces anything off.
 */
export function parsePage(raw: string, fallbackId: string): ParsedPage {
  // gray-matter otherwise dispatches ---javascript to an eval-based engine.
  const opening = raw.replace(/^\uFEFF/, "").match(/^---([^\r\n]*)/);
  if (opening && !["", "yaml", "json"].includes(opening[1].trim())) {
    throw new Error(`Unsupported frontmatter language in ${fallbackId}; only YAML and JSON are allowed.`);
  }
  // Disable gray-matter's unbounded global content cache. It caches before
  // parsing, so a failed parse can otherwise appear valid on the next read.
  const parsed = matter(raw, {});
  const data = parsed.data ?? {};

  const type = (TYPES as readonly string[]).includes(data.type)
    ? (data.type as PageType)
    : "concept";
  const tier = (TIERS as readonly string[]).includes(data.tier)
    ? (data.tier as Tier)
    : inferTier(type);
  const status = (STATUSES as readonly string[]).includes(data.status)
    ? (data.status as Status)
    : "stub";

  const frontmatter: Frontmatter = {
    ...data,
    id: typeof data.id === "string" && data.id ? data.id : fallbackId,
    title: typeof data.title === "string" && data.title ? data.title : fallbackId,
    type,
    tier,
    status,
    tags: asStringArray(data.tags),
    aliases: asStringArray(data.aliases),
    sources: asStringArray(data.sources),
    created: typeof data.created === "string" ? data.created : today(),
    updated: typeof data.updated === "string" ? data.updated : today(),
  };

  const trimmed = parsed.content.trim();
  const contentOffset = raw.length - parsed.content.length;
  const leadingOffset = parsed.content.length - parsed.content.trimStart().length;
  const bodyStartLine = raw.slice(0, contentOffset + leadingOffset).split(/\r?\n/).length;
  return { frontmatter, body: trimmed, rawMetadata: { ...data }, bodyStartLine };
}

function inferTier(type: PageType): Tier {
  if (type === "profile" || type === "schema") return "core";
  if (type === "journal" || type === "log") return "episodic";
  return "semantic";
}

/** Serialize frontmatter + body back to a markdown string with stable key order. */
export function serializePage(page: ParsedPage): string {
  const fm = page.frontmatter;
  // Emit core keys in a stable, readable order; append any extras after.
  const ordered: Record<string, unknown> = {
    id: fm.id,
    title: fm.title,
    type: fm.type,
    tier: fm.tier,
    status: fm.status,
    tags: fm.tags,
    aliases: fm.aliases,
    sources: fm.sources,
    created: fm.created,
    updated: fm.updated,
  };
  const known = new Set(Object.keys(ordered));
  for (const [k, v] of Object.entries(fm)) {
    if (!known.has(k)) ordered[k] = v;
  }
  const body = page.body.trim();
  return matter.stringify(body ? `${body}\n` : "", ordered);
}
