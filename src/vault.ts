// Modified for configurable layouts, read-only access and path containment; see docs/AUDIT.md.
import { promises as fs } from "node:fs";
import { randomUUID } from "node:crypto";
import type { VaultOptions } from "./config.js";
import { DEFAULT_RETRIEVAL } from "./config.js";
import { isBookkeeping } from "./write-context.js";
import { assertNoSecrets } from "./secrets.js";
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
  rawMetadata?: Record<string, unknown>;
  bodyStartLine?: number;
  revision?: string;
  rawContent?: string;
}

export interface ScanIssue { path: string; reason: "oversized" | "malformed" | "unavailable" | "permission" | "changed"; }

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
  private cache = new Map<string, { signature: string; page: LoadedPage; bytes: number }>();
  private cacheBytes = 0;
  constructor(public readonly root: string, public readonly options: VaultOptions = {}) {}

  get indexPath(): string { return this.options.indexPath ?? "index.md"; }
  get logPath(): string { return this.options.logPath ?? "log.md"; }
  get limits() { return { ...DEFAULT_RETRIEVAL, ...this.options.retrieval }; }
  get workMode(): boolean { return this.options.workMode ?? !!(this.options.indexPath || this.options.capture); }

  invalidate(relative: string): void { this.forget(relative); }

  /** Shared path policy for a capture target, including a not-yet-created note. */
  async validateNotePath(relative: string): Promise<string> {
    if (!relative || path.isAbsolute(relative) || /[\\:\x00-\x1f\[\]#|`]/.test(relative) ||
      relative.split("/").some((part) => !part || part === "." || part === ".." || /[. ]$/.test(part))) {
      throw new VaultError("Use an exact vault-relative .md path without traversal or special path syntax.");
    }
    const absolute = this.abs(...relative.split("/"));
    if (!this.readable(relative)) throw new VaultError("Target is excluded or reserved for bookkeeping.");
    await this.ensureInside(absolute);
    return absolute;
  }

  /** Capture bookkeeping is isolated; all components still reject junctions. */
  async capturePath(relative: string): Promise<string> {
    if (!/^\.pamyat\/capture(?:\/[a-zA-Z0-9._-]+)*$/.test(relative) || relative.split("/").some((p) => p === "..")) throw new VaultError("Invalid capture bookkeeping path.");
    const absolute = this.abs(...relative.split("/"));
    await this.ensureInside(absolute);
    return absolute;
  }

  async validateBookkeepingPath(kind: "index" | "log"): Promise<string> {
    const absolute = this.abs(kind === "index" ? this.indexPath : this.logPath);
    await this.ensureInside(absolute); return absolute;
  }

  private forget(relative: string): void {
    const old = this.cache.get(relative);
    if (old) this.cacheBytes -= old.bytes;
    this.cache.delete(relative);
  }

  private readable(relative: string): boolean {
    const normalized = relative.split(path.sep).join("/");
    const fold = (s: string) => process.platform === "win32" ? s.toLowerCase() : s;
    const name = fold(normalized);
    if (!name.endsWith(".md") || normalized.split("/").some((p) => p.startsWith(".") || p === "node_modules")) return false;
    if ([this.indexPath, this.logPath].some((p) => fold(p) === name)) return false;
    return !this.options.excludeFolders?.some((p) => name === fold(p) || name.startsWith(fold(p) + "/"));
  }

  assertWritable(): void {
    if (this.options.readOnly || this.options.capture?.mode === "read_only") throw new VaultError("Vault is read-only. Set readOnly: false and an enabled capture policy in local configuration to enable writes.");
    if (this.workMode && !isBookkeeping(this)) throw new VaultError("Review required: configured-vault mutations must use capture proposals.");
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
    const vault = new Vault(await fs.realpath(resolved), options);
    if (!vault.workMode) {
      const captureRoot = vault.abs(".pamyat", "capture");
      try {
        await vault.ensureInside(captureRoot);
        await fs.lstat(captureRoot);
        throw new VaultError("This vault has capture bookkeeping. Reopen with its work configuration; legacy mode is refused.");
      } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    }
    return vault;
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
      await this.ensureInside(dir);
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch (error) { throw new VaultError(`Cannot scan ${this.rel(dir)}: ${(error as Error).message}`); }
      for (const e of entries) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) {
          const rel = this.rel(abs);
          const excluded = this.options.excludeFolders?.some((p) => process.platform === "win32" ? p.toLowerCase() === rel.toLowerCase() : p === rel);
          if (!skipDirs.has(e.name) && !e.name.startsWith(".") && !excluded) await walk(abs);
        } else if (e.isFile() && e.name.endsWith(".md")) {
          const rel = this.rel(abs);
          if (!this.readable(rel)) continue;
          out.push({ id: e.name.replace(/\.md$/, ""), relPath: rel, absPath: abs });
        }
      }
    };
    await walk(this.root);
    const visible = new Set(out.map((r) => r.relPath));
    for (const key of this.cache.keys()) if (!visible.has(key)) this.forget(key);
    out.sort((a, b) => a.relPath.localeCompare(b.relPath));
    return out;
  }

  async loadAll(): Promise<LoadedPage[]> {
    const scan = await this.scanPages();
    if (scan.issues.length) throw new VaultError(`Incomplete scan: ${scan.issues.length} document(s) could not be read. First: ${scan.issues[0].path} (${scan.issues[0].reason}).`);
    return scan.pages;
  }

  /** Re-scan membership each time; only parsed unchanged files are reused. */
  async scanPages(): Promise<{ pages: LoadedPage[]; issues: ScanIssue[] }> {
    const refs = await this.listPageRefs();
    const pages: LoadedPage[] = [];
    const issues: ScanIssue[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(16, refs.length) }, async () => {
      while (next < refs.length) {
        const ref = refs[next++];
        try { pages.push(await this.loadRef(ref)); }
        catch (error) {
          this.forget(ref.relPath);
          issues.push({ path: ref.relPath, reason: error instanceof DocumentError ? error.reason : ["EPERM", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "") ? "permission" : "unavailable" });
        }
      }
    }));
    pages.sort((a,b) => a.relPath.localeCompare(b.relPath));
    issues.sort((a,b) => a.path.localeCompare(b.path));
    return { pages, issues };
  }

  private async loadRef(ref: PageRef): Promise<LoadedPage> {
    for (let attempt = 1; ; attempt++) {
      try { return await this.readSnapshot(ref); }
      catch (error) {
        const transient = error instanceof DocumentError && error.reason === "changed" ||
          ["EBUSY", "EAGAIN", "ESTALE"].includes((error as NodeJS.ErrnoException).code ?? "");
        if (!transient || attempt === 3) throw error;
      }
    }
  }

  private async readSnapshot(ref: PageRef): Promise<LoadedPage> {
    while (this.cacheBytes > this.limits.maxCacheBytes && this.cache.size) this.forget(this.cache.keys().next().value!);
    await this.ensureInside(ref.absPath);
    const stat = await fs.stat(ref.absPath);
    if (!this.readable(ref.relPath)) { this.forget(ref.relPath); throw new VaultError("Document is excluded from retrieval."); }
    if (stat.size > this.limits.maxFileBytes) throw new DocumentError("oversized");
    const signature = `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
    const cached = this.cache.get(ref.relPath);
    if (cached?.signature === signature) return cached.page;
    this.forget(ref.relPath);
    // Bound the read even if a file grows between stat and read.
    const handle = await fs.open(ref.absPath, "r");
    let raw: string;
    try {
      const buffer = Buffer.alloc(Math.min(stat.size + 1, this.limits.maxFileBytes + 1));
      let bytesRead = 0;
      while (bytesRead < buffer.length) {
        const chunk = await handle.read(buffer, bytesRead, buffer.length - bytesRead, bytesRead);
        if (!chunk.bytesRead) break;
        bytesRead += chunk.bytesRead;
      }
      const sameFile = (other: typeof stat) => other.isFile() && other.dev === stat.dev &&
        other.ino === stat.ino && other.size === stat.size && other.mtimeMs === stat.mtimeMs;
      const after = await handle.stat();
      if (!sameFile(after) || bytesRead !== stat.size) throw new DocumentError("changed");
      if (after.ctimeMs !== stat.ctimeMs) {
        // A sync provider may touch metadata during access. Confirm every byte on
        // the same open handle before accepting the otherwise stable snapshot.
        const check = Buffer.alloc(bytesRead);
        let offset = 0;
        while (offset < bytesRead) {
          const read = await handle.read(check, offset, bytesRead - offset, offset);
          if (!read.bytesRead) throw new DocumentError("changed");
          offset += read.bytesRead;
        }
        if (!check.equals(buffer.subarray(0, bytesRead))) throw new DocumentError("changed");
      }
      await this.ensureInside(ref.absPath);
      if (!sameFile(await fs.stat(ref.absPath))) throw new DocumentError("changed");
      raw = buffer.subarray(0, bytesRead).toString("utf8");
      if (!Buffer.from(raw, "utf8").equals(buffer.subarray(0, bytesRead))) throw new DocumentError("malformed");
    } finally { await handle.close(); }
    let parsed: ParsedPage;
    try { parsed = parsePage(raw, ref.id); } catch { throw new DocumentError("malformed"); }
    const page = { ...ref, ...parsed, frontmatter: { ...parsed.frontmatter, id: ref.id }, mtimeMs: stat.mtimeMs, revision: signature, rawContent: raw };
    const bytes = stat.size + 1024;
    // Another concurrent request may have populated this key while we read it.
    this.forget(ref.relPath);
    while (this.cacheBytes + bytes > this.limits.maxCacheBytes && this.cache.size) this.forget(this.cache.keys().next().value!);
    if (bytes <= this.limits.maxCacheBytes) {
      this.cache.set(ref.relPath, { signature, page, bytes }); this.cacheBytes += bytes;
    }
    return page;
  }

  async load(id: string): Promise<LoadedPage | null> {
    const ref = await this.findById(id);
    if (!ref) return null;
    return this.loadRef(ref);
  }

  /** Atomic write: temp file in the same dir, then rename over the target. */
  private async atomicWrite(absPath: string, content: string): Promise<void> {
    this.assertWritable();
    assertNoSecrets(content);
    if (this.workMode && ![this.abs(this.indexPath), this.abs(this.logPath)].includes(absPath)) throw new VaultError("Bookkeeping capability cannot modify notes.");
    await this.ensureInside(absPath);
    await fs.mkdir(path.dirname(absPath), { recursive: true });
    const tmp = path.join(
      path.dirname(absPath),
      `.${path.basename(absPath)}.${randomUUID()}.tmp`
    );
    try {
      await fs.writeFile(tmp, content, { encoding: "utf8", flag: "wx" });
      await fs.rename(tmp, absPath);
      this.forget(this.rel(absPath));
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
    if (this.workMode) throw new VaultError("Use a revision-validated capture proposal to update configured notes.");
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
    if (this.workMode) throw new VaultError("Deletion is not supported in configured mode.");
    const ref = await this.findById(id);
    if (!ref) return false;
    await this.ensureInside(ref.absPath);
    await fs.unlink(ref.absPath);
    this.forget(ref.relPath);
    return true;
  }

  /** Append a line to log.md, creating it if needed. */
  async appendLog(line: string): Promise<void> {
    this.assertWritable();
    assertNoSecrets(line);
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
    if (!this.readable(this.rel(absPath))) throw new VaultError("Document is excluded from retrieval.");
    const page = await this.load(relPath);
    if (!page) throw new VaultError("Document not found or not available for retrieval.");
    return page.rawContent!;
  }

  async writeRawFile(relPath: string, content: string): Promise<void> {
    const absPath = this.abs(...relPath.split("/"));
    await this.atomicWrite(absPath, content);
  }
}

class DocumentError extends VaultError {
  constructor(public readonly reason: "oversized" | "malformed" | "changed") { super(`Document ${reason}; no content returned.`); }
}

/** Expand a leading `~` to the user's home directory. */
export function expandHome(p: string): string {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}
