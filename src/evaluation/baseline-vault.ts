// Modified for configurable layouts, read-only access and path containment; see docs/AUDIT.md.
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import type { VaultOptions } from "../config.js";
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
} from "./baseline-frontmatter.js";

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
  constructor(public readonly root: string, public readonly options: VaultOptions = {}) {}

  get indexPath(): string { return this.options.indexPath ?? "index.md"; }
  get logPath(): string { return this.options.logPath ?? "log.md"; }

  assertWritable(): void {
    if (this.options.readOnly) throw new VaultError("Vault is read-only. Set readOnly: false in local configuration to enable writes.");
  }

  /** Resolve and validate that the vault root exists and looks initialized. */
  static async open(root: string, options: VaultOptions = {}): Promise<Vault> {
    const resolved = path.resolve(expandHome(root));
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
    return new Vault(await fs.realpath(resolved), options);
  }

  abs(...parts: string[]): string {
    return path.join(this.root, ...parts);
  }

  /** Convert an absolute path to a posix-style vault-relative path. */
  rel(absPath: string): string {
    return path.relative(this.root, absPath).split(path.sep).join("/");
  }

  /** Guard against path traversal outside the vault. */
  private async ensureInside(absPath: string): Promise<void> {
    const rel = path.relative(this.root, absPath);
    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      throw new VaultError(`Refusing to access path outside the vault: ${absPath}`);
    }
    let current = this.root;
    for (const part of rel.split(path.sep).filter(Boolean)) {
      current = path.join(current, part);
      try {
        if ((await fs.lstat(current)).isSymbolicLink()) {
          throw new VaultError(`Refusing symbolic link or junction: ${current}`);
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") break;
        throw error;
      }
    }
  }

  /** Where a new page of a given type should live. */
  defaultRelPath(type: PageType, id: string): string {
    const dir = this.options.folders?.[type] ?? TYPE_DIRS[type] ?? "wiki/concepts";
    return dir ? `${dir}/${id}.md` : `${id}.md`;
  }

  /** Find an existing page by slug, searching the standard folders. */
  async findById(id: string): Promise<PageRef | null> {
    const all = await this.listPageRefs();
    const matches = all.filter((r) => r.id === id);
    if (matches.length > 1) throw new VaultError(`Ambiguous page id "${id}": ${matches.map((r) => r.relPath).join(", ")}. Use a relative .md path to read it.`);
    return matches[0] ?? all.find((r) => r.relPath === id) ?? null;
  }

  /** Walk the vault for all markdown pages (excludes index.md / log.md). */
  async listPageRefs(): Promise<PageRef[]> {
    const out: PageRef[] = [];
    const skipDirs = new Set([".git", ".obsidian", ".trash", ".pamyat", "node_modules"]);
    const walk = async (dir: string): Promise<void> => {
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch (error) { throw new VaultError(`Cannot scan ${this.rel(dir)}: ${(error as Error).message}`); }
      for (const e of entries) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) {
          const rel = this.rel(abs);
          if (!skipDirs.has(e.name) && !this.options.excludeFolders?.includes(rel)) await walk(abs);
        } else if (e.isFile() && e.name.endsWith(".md")) {
          const rel = this.rel(abs);
          if (rel === this.indexPath || rel === this.logPath) continue;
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
    await this.ensureInside(ref.absPath);
    const raw = await fs.readFile(ref.absPath, "utf8");
    const stat = await fs.stat(ref.absPath);
    const { frontmatter, body } = parsePage(raw, ref.id);
    return { ...ref, frontmatter: { ...frontmatter, id: ref.id }, body, mtimeMs: stat.mtimeMs };
  }

  async load(id: string): Promise<LoadedPage | null> {
    const ref = await this.findById(id);
    if (!ref) return null;
    return this.loadRef(ref);
  }

  /** Atomic write: temp file in the same dir, then rename over the target. */
  private async atomicWrite(absPath: string, content: string): Promise<void> {
    this.assertWritable();
    await this.ensureInside(absPath);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    const tmp = path.join(
      path.dirname(absPath),
      `.${path.basename(absPath)}.${randomUUID()}.tmp`
    );
    try {
      await fs.writeFile(tmp, content, { encoding: "utf8", flag: "wx" });
      await fs.rename(tmp, absPath);
    } finally {
      await fs.rm(tmp, { force: true });
    }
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
    this.assertWritable();
    const id = input.frontmatter.id;
    if (!id) throw new VaultError("Cannot write a page without an id.");
    if (/[\\/:\x00-\x1f]/.test(id) || id === "." || id === "..") throw new VaultError("Page id must be a filename, without path separators or traversal.");

    const existing = await this.findById(id);
    const relPath =
      input.relPath ??
      existing?.relPath ??
      this.defaultRelPath(input.frontmatter.type, id);
    const absPath = this.abs(...relPath.split("/"));
    if ([this.indexPath, this.logPath].some((p) => this.abs(p).toLowerCase() === absPath.toLowerCase())) {
      throw new VaultError("Page path is reserved for Pamyat bookkeeping.");
    }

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
    this.assertWritable();
    const ref = await this.findById(id);
    if (!ref) return false;
    await this.ensureInside(ref.absPath);
    await fs.unlink(ref.absPath);
    return true;
  }

  /** Append a line to log.md, creating it if needed. */
  async appendLog(line: string): Promise<void> {
    this.assertWritable();
    const absPath = this.abs(this.logPath);
    await this.ensureInside(absPath);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    let prefix = "";
    try {
      const cur = await fs.readFile(absPath, "utf8");
      if (cur.length && !cur.endsWith("\n")) prefix = "\n";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      prefix = "# Log\n\n";
    }
    await fs.appendFile(absPath, `${prefix}${line}\n`, "utf8");
  }

  async readRawFile(relPath: string): Promise<string> {
    const absPath = this.abs(...relPath.split("/"));
    await this.ensureInside(absPath);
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
