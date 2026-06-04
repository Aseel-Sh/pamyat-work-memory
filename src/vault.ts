import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  Frontmatter,
  ParsedPage,
  PageType,
  Tier,
  parsePage,
  serializePage,
  today,
} from "./frontmatter.js";

/** Folder each page type lives in, relative to the vault root. */
const TYPE_DIRS: Record<PageType, string> = {
  profile: "core",
  schema: "core",
  entity: "wiki/entities",
  concept: "wiki/concepts",
  synthesis: "wiki/syntheses",
  source: "raw",
  journal: "journal",
  index: "",
  log: "",
};

export interface PageRef {
  /** Stable slug (filename without extension). */
  id: string;
  /** Path relative to vault root, posix-style, e.g. "wiki/entities/foo.md". */
  relPath: string;
  absPath: string;
}

export interface LoadedPage extends PageRef {
  frontmatter: Frontmatter;
  body: string;
  mtimeMs: number;
}

export interface WriteResult {
  ref: PageRef;
  created: boolean;
}

export class VaultError extends Error {}

/**
 * A Pamyat vault: a directory of markdown files that is the source of truth.
 * All mutations go through here so bookkeeping (frontmatter stamping, index
 * rebuild, log append) stays consistent — the "blessed write path".
 */
export class Vault {
  constructor(public readonly root: string) {}

  /** Resolve and validate that the vault root exists and looks initialized. */
  static async open(root: string): Promise<Vault> {
    const resolved = path.resolve(root);
    let stat;
    try {
      stat = await fs.stat(resolved);
    } catch {
      throw new VaultError(
        `Vault not found at ${resolved}. Run \`pamyat init "${resolved}"\` first.`
      );
    }
    if (!stat.isDirectory()) {
      throw new VaultError(`Vault path is not a directory: ${resolved}`);
    }
    return new Vault(resolved);
  }

  abs(...parts: string[]): string {
    return path.join(this.root, ...parts);
  }

  /** Convert an absolute path to a posix-style vault-relative path. */
  rel(absPath: string): string {
    return path.relative(this.root, absPath).split(path.sep).join("/");
  }

  /** Guard against path traversal outside the vault. */
  private ensureInside(absPath: string): void {
    const rel = path.relative(this.root, absPath);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new VaultError(`Refusing to access path outside the vault: ${absPath}`);
    }
  }

  /** Where a new page of a given type should live. */
  defaultRelPath(type: PageType, id: string): string {
    const dir = TYPE_DIRS[type] ?? "wiki/concepts";
    return dir ? `${dir}/${id}.md` : `${id}.md`;
  }

  /** Find an existing page by slug, searching the standard folders. */
  async findById(id: string): Promise<PageRef | null> {
    const all = await this.listPageRefs();
    return all.find((r) => r.id === id) ?? null;
  }

  /** Walk the vault for all markdown pages (excludes index.md / log.md). */
  async listPageRefs(): Promise<PageRef[]> {
    const out: PageRef[] = [];
    const skipDirs = new Set([".git", ".obsidian", "node_modules"]);
    const walk = async (dir: string): Promise<void> => {
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (!skipDirs.has(e.name)) await walk(abs);
        } else if (e.isFile() && e.name.endsWith(".md")) {
          const rel = this.rel(abs);
          if (rel === "index.md" || rel === "log.md") continue;
          out.push({ id: e.name.replace(/\.md$/, ""), relPath: rel, absPath: abs });
        }
      }
    };
    await walk(this.root);
    out.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return out;
  }

  async loadAll(): Promise<LoadedPage[]> {
    const refs = await this.listPageRefs();
    const pages = await Promise.all(refs.map((r) => this.loadRef(r)));
    return pages;
  }

  private async loadRef(ref: PageRef): Promise<LoadedPage> {
    const raw = await fs.readFile(ref.absPath, "utf8");
    const stat = await fs.stat(ref.absPath);
    const { frontmatter, body } = parsePage(raw, ref.id);
    return { ...ref, frontmatter, body, mtimeMs: stat.mtimeMs };
  }

  async load(id: string): Promise<LoadedPage | null> {
    const ref = await this.findById(id);
    if (!ref) return null;
    return this.loadRef(ref);
  }

  /** Atomic write: temp file in the same dir, then rename over the target. */
  private async atomicWrite(absPath: string, content: string): Promise<void> {
    this.ensureInside(absPath);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    const tmp = path.join(
      path.dirname(absPath),
      `.${path.basename(absPath)}.${process.pid}.${Date.now()}.tmp`
    );
    await fs.writeFile(tmp, content, "utf8");
    await fs.rename(tmp, absPath);
  }

  /**
   * Create or update a page. Stamps `updated` (and `created` on creation),
   * forces `id` to match the filename, and writes atomically.
   *
   * `expectedMtimeMs`, if given, guards against clobbering an out-of-band edit
   * (e.g. you edited the page in Obsidian since the agent last read it).
   */
  async writePage(input: {
    frontmatter: Frontmatter;
    body: string;
    relPath?: string;
    expectedMtimeMs?: number;
  }): Promise<WriteResult> {
    const id = input.frontmatter.id;
    if (!id) throw new VaultError("Cannot write a page without an id.");

    const existing = await this.findById(id);
    const relPath =
      input.relPath ??
      existing?.relPath ??
      this.defaultRelPath(input.frontmatter.type, id);
    const absPath = this.abs(...relPath.split("/"));

    if (existing && input.expectedMtimeMs != null) {
      const stat = await fs.stat(existing.absPath);
      if (Math.floor(stat.mtimeMs) > Math.floor(input.expectedMtimeMs)) {
        throw new VaultError(
          `Conflict: "${id}" changed on disk since you read it (likely an edit ` +
            `in Obsidian). Re-read the page and retry.`
        );
      }
    }

    const now = today();
    const fm: Frontmatter = {
      ...input.frontmatter,
      id,
      updated: now,
      created: existing ? input.frontmatter.created : input.frontmatter.created || now,
    };

    const page: ParsedPage = { frontmatter: fm, body: input.body };
    await this.atomicWrite(absPath, serializePage(page));

    return {
      ref: { id, relPath, absPath },
      created: !existing,
    };
  }

  async deletePage(id: string): Promise<boolean> {
    const ref = await this.findById(id);
    if (!ref) return false;
    this.ensureInside(ref.absPath);
    await fs.unlink(ref.absPath);
    return true;
  }

  /** Append a line to log.md, creating it if needed. */
  async appendLog(line: string): Promise<void> {
    const absPath = this.abs("log.md");
    let prefix = "";
    try {
      const cur = await fs.readFile(absPath, "utf8");
      if (cur.length && !cur.endsWith("\n")) prefix = "\n";
    } catch {
      prefix = "# Log\n\n";
    }
    await fs.appendFile(absPath, `${prefix}${line}\n`, "utf8");
  }

  async readRawFile(relPath: string): Promise<string> {
    const absPath = this.abs(...relPath.split("/"));
    this.ensureInside(absPath);
    return fs.readFile(absPath, "utf8");
  }

  async writeRawFile(relPath: string, content: string): Promise<void> {
    const absPath = this.abs(...relPath.split("/"));
    await this.atomicWrite(absPath, content);
  }
}

/** Expand a leading `~` to the user's home directory. */
export function expandHome(p: string): string {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}
