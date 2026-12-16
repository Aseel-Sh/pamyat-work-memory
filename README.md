# Pamyat

**Engineering memory MVP.** [Windows installation for an existing Obsidian vault](docs/MVP-SETUP.md) · [MVP audit and limitations](docs/MVP-AUDIT.md) · [Acceptance findings and live checklist](docs/MVP-ACCEPTANCE.md). Direct mode supports selective search, reading, and targeted note maintenance through Claude Code. Start read-only and enable writes when ready.

> **Customized work-memory foundation.** This checkout extends upstream Pamyat
> with local JSON configuration, existing-vault folder mappings, project
> vocabulary, read-only defaults in configured mode, and security fixes.
> Start with [work-laptop setup](docs/SETUP.md),
> [audit and test results](docs/AUDIT.md),
> [architecture decisions](docs/ARCHITECTURE.md), and
> [security and limitations](docs/SECURITY.md).
> Use Node.js >=22 for this checkout. For an existing vault, use
> `serve --config config/work.local.json`; do not run `init` on it.
> The quick start below describes the retained upstream workflow for new vaults.

Iteration 2 adds local heading-aware retrieval, explicit evidence and dates,
project-scoped/related search, context budgets and targeted passage expansion.
See [retrieval interfaces](docs/RETRIEVAL.md) and
[benchmark/evaluation results](docs/BENCHMARKS.md). No embedding service, AI API,
database, background worker or automatic note capture is involved.

Iteration 3 adds explicit source-aware capture and safe incremental updates.
Configured writes use `capture` → `review` → `apply`, default to local operator
review and require exact revisions. See the [capture guide](docs/CAPTURE.md)
and [fictional before/after examples](docs/CAPTURE-EXAMPLES.md). Work-mode legacy
write/log/rename cannot bypass this policy. Controlled automatic capture is
explicitly opt-in; no session hooks or scraping are installed.

Iteration 4 adds six reusable Claude Code skills and an explicit work-session
Windows launcher. Start with the [everyday workflow/install guide](docs/WORKFLOWS.md)
and [measured SDK traces](docs/WORKFLOW-EVALUATION.md). Existing retrieval/capture
backends are reused. Work skills are not installed globally; prior user-scoped
MCP registrations need deliberate review before personal use. No actual
work-laptop configuration was changed, and actual Claude client acceptance remains.

Iteration 4.5 adds a [competitive and product evaluation](docs/COMPETITIVE-EVALUATION.md)
with broader frozen engineering/progress questions, public retrieval checks and
fuller observable token overhead. It identifies retrieval/approval-friction limits;
production architecture is unchanged. Response-token estimates are not total
Claude usage. The development-only harness is under `evaluation/iteration45`
and excluded from the production package.

Iteration 4.6 adds [measured retrieval improvements](docs/ITERATION-4.6.md), explicit
project membership, [contribution events](docs/CONTRIBUTIONS.md), compact Claude
guidance and a per-proposal local review queue. No new production dependency,
model service, database or background process is introduced.

Iteration 5 adds [professional goals and sourced reporting drafts](docs/PROFESSIONAL.md)
using the existing contribution histories, complete inventories and reviewed writes.
See [fictional examples](docs/PROFESSIONAL-EXAMPLES.md) and [measurements](docs/ITERATION-5.md).
Reports are read-only by default; no automatic sending, saving or scheduled work.

Iteration 5.5 adds [lossless context optimizations](docs/ITERATION-5.5.md), preserving
full evidence inspection, existing storage/retrieval and independent review.

A personal **second brain that any LLM agent can read and maintain** through one
shared MCP interface.

Pamyat is an [MCP](https://modelcontextprotocol.io) server over an Obsidian-style
vault of markdown files. Connect Claude, Codex, or any MCP client, and it can
ingest sources, file notes, cross-link pages, and keep the whole knowledge base
consistent — behaving the same way regardless of which agent is driving.

It takes the "LLM-maintained wiki" idea and moves the discipline into the tool
layer: the conventions and workflow ship *inside* the server, so every agent
gets identical guidance with zero per-agent setup.

> _pamyat_ (память) — Russian for "memory".

## Design in one breath

- **Markdown is the source of truth.** A directory of `.md` files + `[[wikilinks]]`.
  Human-browsable in Obsidian, git-versionable, natively read/written by LLMs.
  Any database would only be a derived index — never the store.
- **The MCP is the blessed write path.** Every write stamps frontmatter, rebuilds
  the index from a full scan (so it can't drift), and appends to the log.
- **Tiered memory that actually consolidates.** Pages carry a `tier`
  (core / semantic / episodic) and a `status` (stub → active → stable). Knowledge
  is promoted upward over time via `lint` — a reviewed step, never silent.
- **Engine and vault are separate.** This repo is the reusable engine; your notes
  live in a vault elsewhere. The vault path is configuration.

## Privacy and safety

- **Your vault stays on your filesystem.** Pamyat has no hosted service, account,
  telemetry, or built-in cloud sync.
- **Only the configured vault is writable.** Page operations are contained within
  the vault root, and writes use temporary files plus atomic replacement.
- **Your MCP client controls model access.** A connected client may send page
  content to its model provider, so review that client's privacy and retention
  settings before storing sensitive material.
- **Keep the vault separate from this repository.** Personal vaults, local env
  files, dependencies, and build output are excluded from Git by default.

## Quick start

You need [Node.js](https://nodejs.org) 22+. Three steps: install, make a vault,
point your agent at it.

```bash
# 1. Install (builds itself on install, exposes the `pamyat` command)
npm install -g github:psy-op/Pamyat

# 2. Scaffold a vault wherever you want your brain to live
pamyat init ~/brain
```

**3. Connect your agent — one line each:**

```bash
# Claude Code
claude mcp add pamyat --scope user -- pamyat serve --vault ~/brain

# Codex
codex mcp add pamyat -- pamyat serve --vault ~/brain
```

For another MCP client, use the equivalent stdio configuration:

```json
{
  "mcpServers": {
    "pamyat": {
      "command": "pamyat",
      "args": ["serve", "--vault", "/absolute/path/to/brain"]
    }
  }
}
```

That's it. Restart the agent, then say *"read my schema and write my profile."*
Open `~/brain` in Obsidian to watch pages appear as the agent works.

> The server hands every client its operating manual on connect — no
> system-prompt or `CLAUDE.md`/`AGENTS.md` editing needed. Any MCP client works;
> the two above are just the common ones.

<details>
<summary>From source instead of a global install</summary>

```bash
git clone https://github.com/psy-op/Pamyat.git && cd Pamyat
npm install && npm run build
node dist/index.js init ~/brain
# then use:  node /abs/path/to/Pamyat/dist/index.js serve --vault ~/brain
```

Or set `PAMYAT_VAULT=~/brain` and run `pamyat serve` (the `--vault` flag wins
over the env var).
</details>

## Tools

| tool     | what it does                                                                 |
|----------|------------------------------------------------------------------------------|
| `search` | ranked keyword + frontmatter-filter search; use before answering             |
| `read`   | read full pages (frontmatter + body) by slug                                 |
| `write`  | create/update a page (overwrite/append/prepend); rebuilds index + log        |
| `link`   | list backlinks, or rename a slug and rewrite every inbound `[[link]]`         |
| `log`    | append a timestamped entry to `log.md`                                        |
| `lint`   | health-check: broken links, orphans, stale stubs, duplicates, promotions     |
| `projects` | list/resolve configured names, aliases, abbreviations and relationships |

## Vault layout

```
brain/
  core/            # profile.md, schema.md — always-loaded tier
  raw/             # immutable source documents
  wiki/
    entities/  concepts/  syntheses/
  journal/         # episodic dated captures
  index.md         # auto-generated catalog (rebuilt on every write)
  log.md           # append-only chronological record
```

`core/schema.md` holds *this* vault's conventions — page templates, tag taxonomy —
and is yours to evolve. The server's universal rules are fixed; schema.md is not.

## Develop

```bash
npm run dev     # tsc --watch
npm test        # build + run the in-process MCP integration tests
node dist/index.js lint --vault ~/brain   # one-off health report
```

## Contributing

Issues and PRs welcome. The whole thing is small on purpose: the MCP stays
thin. Prefer improving the existing six tools over adding new ones — markdown
is the source of truth, and any extra capability should keep it that way.

## License

[Apache License 2.0](./LICENSE). Free to use, modify, and distribute.
