import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Vault } from "./vault.js";
import { Frontmatter, TYPES, TIERS, STATUSES, slugify, today } from "./frontmatter.js";
import { rebuildIndex } from "./index-file.js";
import { search } from "./search.js";
import { lint } from "./lint.js";
import { backlinksTo, renamePage } from "./links.js";
import { SERVER_INSTRUCTIONS } from "./instructions.js";

type TextResult = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(text: string): TextResult {
  return { content: [{ type: "text", text }] };
}
function fail(text: string): TextResult {
  return { content: [{ type: "text", text }], isError: true };
}

function logStamp(): string {
  return new Date().toISOString().slice(0, 16).replace("T", " ");
}

export function createServer(vault: Vault): McpServer {
  const server = new McpServer(
    { name: "pamyat", version: "0.1.0" },
    { instructions: SERVER_INSTRUCTIONS }
  );

  // ---- search ------------------------------------------------------------
  server.registerTool(
    "search",
    {
      title: "Search the brain",
      description:
        "Find relevant pages by keyword and/or frontmatter filters (type, tier, " +
        "status, tag). Use this first when answering a question, then `read` the hits. " +
        "Returns ranked id, title, metadata, and a snippet.",
      inputSchema: {
        query: z.string().optional().describe("Keywords; omit to list by filter only."),
        type: z.enum(TYPES).optional(),
        tier: z.enum(TIERS).optional(),
        status: z.enum(STATUSES).optional(),
        tag: z.string().optional(),
        limit: z.number().int().positive().max(100).optional(),
      },
    },
    async (args) => {
      const hits = await search(vault, args);
      if (hits.length === 0) return ok("No matching pages.");
      const lines = hits.map(
        (h) =>
          `- [[${h.id}|${h.title}]] (${h.type}/${h.tier}, ${h.status}) — ${h.snippet}`
      );
      return ok(`${hits.length} result(s):\n${lines.join("\n")}`);
    }
  );

  // ---- read --------------------------------------------------------------
  server.registerTool(
    "read",
    {
      title: "Read pages",
      description:
        "Read one or more pages in full (frontmatter + body) by slug id. Always read " +
        "core/schema.md once per session before writing.",
      inputSchema: {
        ids: z.array(z.string()).min(1).describe("Page slugs to read, e.g. ['schema','sleep']."),
      },
    },
    async (args) => {
      const parts: string[] = [];
      for (const id of args.ids) {
        const page = await vault.load(id);
        if (!page) {
          parts.push(`### ${id}\n_(not found)_`);
          continue;
        }
        const fm = page.frontmatter;
        parts.push(
          `### ${fm.id} — ${fm.title}\n` +
            `type: ${fm.type} · tier: ${fm.tier} · status: ${fm.status} · ` +
            `tags: ${fm.tags.join(", ") || "—"} · updated: ${fm.updated} · mtime: ${Math.floor(page.mtimeMs)}\n\n` +
            page.body
        );
      }
      return ok(parts.join("\n\n---\n\n"));
    }
  );

  // ---- write -------------------------------------------------------------
  server.registerTool(
    "write",
    {
      title: "Create or update a page",
      description:
        "Create or update a page (the blessed write path). Stamps frontmatter and " +
        "rebuilds the index + log automatically. mode 'append'/'prepend' adds to the " +
        "existing body; 'overwrite' (default) replaces it. Pass expectedMtime (from a " +
        "prior `read`) to guard against clobbering an out-of-band edit.",
      inputSchema: {
        id: z.string().optional().describe("Slug; auto-derived from title if omitted."),
        title: z.string().describe("Human-readable title."),
        type: z.enum(TYPES).describe("Page type — picks the folder."),
        body: z.string().describe("Markdown body (without frontmatter)."),
        tier: z.enum(TIERS).optional(),
        status: z.enum(STATUSES).optional(),
        tags: z.array(z.string()).optional(),
        aliases: z.array(z.string()).optional(),
        sources: z.array(z.string()).optional(),
        mode: z.enum(["overwrite", "append", "prepend"]).optional(),
        expectedMtime: z.number().optional(),
      },
    },
    async (args) => {
      const id = args.id || slugify(args.title);
      const existing = await vault.load(id);

      let body = args.body;
      if (existing && args.mode === "append") body = `${existing.body}\n\n${args.body}`;
      if (existing && args.mode === "prepend") body = `${args.body}\n\n${existing.body}`;

      const fm: Frontmatter = {
        ...(existing?.frontmatter ?? {}),
        id,
        title: args.title,
        type: args.type,
        tier: args.tier ?? existing?.frontmatter.tier ?? defaultTier(args.type),
        status: args.status ?? existing?.frontmatter.status ?? "stub",
        tags: args.tags ?? existing?.frontmatter.tags ?? [],
        aliases: args.aliases ?? existing?.frontmatter.aliases ?? [],
        sources: args.sources ?? existing?.frontmatter.sources ?? [],
        created: existing?.frontmatter.created ?? today(),
        updated: today(),
      };

      try {
        const res = await vault.writePage({
          frontmatter: fm,
          body,
          expectedMtimeMs: args.expectedMtime,
        });
        await rebuildIndex(vault);
        await vault.appendLog(
          `## [${logStamp()}] ${res.created ? "create" : "update"} | ${fm.type} | [[${id}|${fm.title}]]`
        );
        return ok(
          `${res.created ? "Created" : "Updated"} [[${id}]] at ${res.ref.relPath}. Index + log updated.`
        );
      } catch (e) {
        return fail((e as Error).message);
      }
    }
  );

  // ---- link --------------------------------------------------------------
  server.registerTool(
    "link",
    {
      title: "Links & rename",
      description:
        "Manage cross-references. action 'backlinks': list pages linking to a target. " +
        "action 'rename': change a page's slug and rewrite every inbound [[link]] so " +
        "nothing orphans (never hand-edit filenames).",
      inputSchema: {
        action: z.enum(["backlinks", "rename"]),
        id: z.string().describe("Target page slug."),
        to: z.string().optional().describe("New slug (required for rename)."),
      },
    },
    async (args) => {
      if (args.action === "backlinks") {
        const pages = await vault.loadAll();
        const links = backlinksTo(args.id, pages);
        if (links.length === 0) return ok(`No pages link to [[${args.id}]].`);
        return ok(
          `${links.length} backlink(s) to [[${args.id}]]:\n` +
            links.map((l) => `- [[${l.from}]] (${l.relPath})`).join("\n")
        );
      }
      // rename
      if (!args.to) return fail("rename requires a 'to' slug.");
      const to = slugify(args.to);
      try {
        const { rewritten, movedTo } = await renamePage(vault, args.id, to);
        await rebuildIndex(vault);
        await vault.appendLog(
          `## [${logStamp()}] rename | [[${args.id}]] -> [[${to}]] (${rewritten.length} links rewritten)`
        );
        return ok(
          `Renamed [[${args.id}]] -> [[${to}]] (${movedTo}). ` +
            `Rewrote inbound links in ${rewritten.length} page(s): ${rewritten.join(", ") || "none"}.`
        );
      } catch (e) {
        return fail((e as Error).message);
      }
    }
  );

  // ---- log ---------------------------------------------------------------
  server.registerTool(
    "log",
    {
      title: "Append a log entry",
      description:
        "Append a timestamped entry to log.md (the chronological record). Use for " +
        "ingests, queries, and lint passes worth remembering.",
      inputSchema: {
        op: z.string().describe("Short op label, e.g. 'ingest', 'query', 'lint'."),
        detail: z.string().describe("One-line description."),
      },
    },
    async (args) => {
      await vault.appendLog(`## [${logStamp()}] ${args.op} | ${args.detail}`);
      return ok("Logged.");
    }
  );

  // ---- lint --------------------------------------------------------------
  server.registerTool(
    "lint",
    {
      title: "Health-check & consolidation",
      description:
        "Scan the whole vault for broken links, orphans, stale stubs, duplicate titles, " +
        "and promotable pages, plus consolidation suggestions. Read-only — apply fixes " +
        "with the user in the loop.",
      inputSchema: {},
    },
    async () => {
      const report = await lint(vault);
      const lines: string[] = [`Scanned ${report.pageCount} pages.`, ""];
      if (report.findings.length === 0) {
        lines.push("No issues found. ✅");
      } else {
        lines.push(`Findings (${report.findings.length}):`);
        for (const f of report.findings) {
          lines.push(`- [${f.kind}]${f.page ? ` ${f.page}:` : ""} ${f.detail}`);
        }
      }
      if (report.suggestions.length) {
        lines.push("", "Consolidation suggestions:");
        for (const s of report.suggestions) lines.push(`- ${s}`);
      }
      return ok(lines.join("\n"));
    }
  );

  return server;
}

function defaultTier(type: (typeof TYPES)[number]) {
  if (type === "profile" || type === "schema") return "core" as const;
  if (type === "journal" || type === "log") return "episodic" as const;
  return "semantic" as const;
}

export async function runStdioServer(vault: Vault): Promise<void> {
  const server = createServer(vault);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
