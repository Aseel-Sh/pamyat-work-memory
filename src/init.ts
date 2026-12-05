// Modified to refuse legacy reinitialization of a capture-managed work vault.
import { promises as fs } from "node:fs";
import path from "node:path";
import { Vault, expandHome } from "./vault.js";
import { rebuildIndex } from "./index-file.js";
import { today } from "./frontmatter.js";

const DIRS = [
  "core",
  "raw",
  "wiki/entities",
  "wiki/concepts",
  "wiki/syntheses",
  "journal",
];

function schemaMd(): string {
  return `---
id: schema
title: Schema & Conventions
type: schema
tier: core
status: stable
tags: [meta]
aliases: [conventions]
sources: []
created: ${today()}
updated: ${today()}
---

# Schema & Conventions

This page defines how *this* vault is organized. The MCP server's universal
operating rules are fixed; everything below is yours to evolve. Edit it as you
learn what works.

## Page types and where they live

| type        | tier     | folder            | purpose                                   |
|-------------|----------|-------------------|-------------------------------------------|
| \`profile\`   | core     | \`core/\`           | who you are; always-loaded context        |
| \`schema\`    | core     | \`core/\`           | this document                             |
| \`synthesis\` | semantic | \`wiki/syntheses/\` | cross-cutting analysis, theses, overviews |
| \`entity\`    | semantic | \`wiki/entities/\`  | a person, place, org, product, project    |
| \`concept\`   | semantic | \`wiki/concepts/\`  | an idea, topic, method, theme             |
| \`source\`    | episodic | \`raw/\`            | an immutable captured source              |
| \`journal\`   | episodic | \`journal/\`        | dated captures, fleeting notes            |

## Frontmatter (every page)

\`\`\`yaml
id: stable-kebab-slug      # == filename; the durable identity, rarely changes
title: Human Readable Name # body H1 matches this
type: entity               # see table above
tier: semantic             # core | semantic | episodic
status: stub               # stub -> active -> stable, as evidence accumulates
tags: [area/health, topic/sleep]
aliases: [other names it might be linked by]
sources: ["[[raw/some-source]]"]   # provenance for derived pages
created: YYYY-MM-DD
updated: YYYY-MM-DD         # the server stamps created/updated for you
\`\`\`

## Body templates

**Entity / Concept**
\`\`\`markdown
# Title

One-sentence definition (becomes the index blurb).

## Summary
## Key facts
## Connections
- [[related-slug]] — how it relates
## Open questions
\`\`\`

**Synthesis**
\`\`\`markdown
# Title

The thesis in one or two sentences.

## Argument
## Evidence
## Counterpoints
## Sources
\`\`\`

## Tag taxonomy (grow this as you go)

Use \`namespace/value\` tags so they stay groupable:
\`area/*\` (health, work, finance…), \`topic/*\`, \`status/*\`, \`source/*\`.

## Linking

- Link generously with \`[[slug]]\`. A page with no inbound links is an orphan —
  lint will flag it.
- To rename a page, use the \`link\` tool's rename action so inbound links follow.
`;
}

function profileMd(): string {
  return `---
id: profile
title: Profile
type: profile
tier: core
status: active
tags: [meta]
aliases: [me, about-me]
sources: []
created: ${today()}
updated: ${today()}
---

# Profile

Always-loaded context about the owner of this brain. Keep it short and durable —
this is the "core" tier. The agent reads it to ground everything else.

## Who I am

_(Fill in: name, what you do, where you are. The agent will help maintain this.)_

## What this brain is for

_(e.g. research, reading notes, projects, life — a general second brain.)_

## How I like the agent to work

_(Preferences: how much to ask before filing, tone, what to emphasize.)_
`;
}

function logMd(): string {
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  return `# Log

## [${stamp}] init | Vault created
`;
}

export interface InitResult {
  root: string;
  created: boolean;
}

/** Scaffold a fresh vault. Idempotent: won't clobber an existing schema.md. */
export async function initVault(target: string): Promise<InitResult> {
  const root = path.resolve(expandHome(target));
  if (await exists(root)) await Vault.open(root); // refuses existing capture-managed work roots
  await fs.mkdir(root, { recursive: true });

  for (const d of DIRS) {
    await fs.mkdir(path.join(root, ...d.split("/")), { recursive: true });
    await writeIfAbsent(path.join(root, ...d.split("/"), ".gitkeep"), "");
  }

  const vault = new Vault(root);
  const schemaExisted = await exists(path.join(root, "core", "schema.md"));

  await writeIfAbsent(path.join(root, "core", "schema.md"), schemaMd());
  await writeIfAbsent(path.join(root, "core", "profile.md"), profileMd());
  await writeIfAbsent(path.join(root, "log.md"), logMd());
  await writeIfAbsent(
    path.join(root, ".gitignore"),
    ".obsidian/workspace*\n.trash/\n"
  );

  await rebuildIndex(vault);

  return { root, created: !schemaExisted };
}

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function writeIfAbsent(p: string, content: string): Promise<void> {
  if (await exists(p)) return;
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, content, "utf8");
}
