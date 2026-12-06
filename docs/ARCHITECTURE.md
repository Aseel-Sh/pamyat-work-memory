# Architecture decisions

ADRs 001–005 record the foundation; ADRs 006–008 describe retrieval;
ADRs 009–011 describe mutation policy. Iteration 4 adds the Claude-facing layer
in ADRs 012–014, reusing the existing backend.

## ADR 001: Extend upstream instead of replacing it

Keep the CLI, six tools, Markdown store, parser, lexical ranker, link utilities,
lint and test harness. Configure behavior at the Vault boundary and add one
project-discovery tool. This keeps future upstream comparisons manageable and
preserves legacy `serve --vault` clients. Legacy mode remains write-enabled;
configured mode is the recommended work-vault entry point.

```mermaid
flowchart LR
  C[Claude Code] <-->|local stdio MCP| S[Pamyat tools]
  J[Local JSON config] --> S
  S --> V[Vault filesystem boundary]
  V <--> M[Existing Markdown folders]
  V --> B[Configured index and log]
  S --> R[Upstream lexical ranking and lint]
```

## ADR 002: Existing folders remain authoritative

Opening a configured vault only checks and canonicalizes the root directory.
It creates nothing and runs no initialization. Scans recurse through existing
folders. Existing pages stay at their paths on update/rename; folder mappings
only place new pages. `.pamyat` is reserved for derived bookkeeping and is not
searched. Overrides may move bookkeeping elsewhere in the vault, but those
specific files are excluded from scans. The config loader resolves relative
vault paths against the config file's directory, independent of the MCP client's
working directory. Paths inside the vault use forward slashes.

New-file types without a mapping fall back to upstream folders. There is no
required folder migration or metadata backfill. Duplicate filename reads can
use full relative `.md` paths; slug updates and rename refuse ambiguous cases.
Supporting all Obsidian link-resolution rules would be a separate iteration.

## ADR 003: Explicit project registry, no model calls

Projects live in local JSON, not code or generated notes. Names, ids, aliases and
abbreviations resolve case-insensitively and must be unique across projects.
Relationships are directed `{type, target}` edges; targets use canonical ids.
Config validation rejects unknown targets and unknown keys. The `projects` tool
returns this registry without modifying the vault.

`search(project: "ALN", query: "launch")` limits retrieval
to notes mentioning the selected project in title, filename, aliases,
tags, body or a custom `projects` frontmatter field (string or array). Matches
use literal names with word boundaries to avoid an abbreviation matching inside
another word. If the entire query resolves to a project, all its names are
treated as alternatives. Other queries retain upstream ranking. Relationships
are returned for explanation but never silently expand retrieval to other
projects. Iteration 2 resolves vocabulary within longer questions and enables
bounded outgoing relationship expansion only with `includeRelated:true`.

## ADR 004: Local storage and explicit write enablement

Configured mode defaults to read-only, enforced both by MCP callbacks and the
Vault mutation methods. Iteration 3 deliberately enabled writes use capture
policy (review by default), not unrestricted legacy tools. The server listens on stdio only and has no AI client,
telemetry, upload, or scheduled process. Claude Code still controls where tool
results go. Enabling writes preserves upstream stamping, full-scan catalog and
log behavior for authorized changes. Read-only is an access control boundary, not a claim that the
connected model itself runs locally.

## ADR 005: Retain bounded scope

No transcript processing, recording, Teams, Outlook, automation framework,
semantic embeddings, background watchers or external AI services. Directory
discovery stays scan-based, with a bounded in-memory document cache introduced
after the Iteration 2 benchmark.

## ADR 006: Improve lexical retrieval at the passage level

The baseline had Recall@5 0.853 and MRR@5 0.765 on the fixed fictional dataset,
and failed to abstain on all four negative questions. Its whole-note OR matching
and first-match snippet were insufficient for section provenance and useful
long-note excerpts. Replace that ranking path with coverage/phrase/heading-aware
local lexical scoring while retaining tool names, input filters, storage,
programmatic search result fields and parser/serializer. The original ranker,
Vault and parser are frozen under `src/evaluation` for comparison only; the
production server never imports them.

`text.ts` normalizes identifiers and questions; `project-retrieval.ts` resolves
configured vocabulary and bounded edges; `passages.ts` segments source sections
and records explicit evidence/date bases; `retrieval.ts` ranks, groups explicit
conflict sources and applies response budgets. `search.ts` retains the existing
programmatic entry points. `server.ts` exposes enriched JSON via `search` and
targeted expansion via an additive alternative to `read`, keeping seven tools.

This improves lexical evidence retrieval, not semantic understanding. No model
calls, inference of truth, automated note changes or embeddings were introduced.
See [RETRIEVAL.md](RETRIEVAL.md) for exact interfaces and ranking rules.

## ADR 007: Metadata-validated cache, no persistent index

The pre-change 5000-note benchmark took 2.05 seconds cold and 1.87 seconds warm.
Reuse parsed unchanged files and derived section/token data in memory. Each
request rediscovers allowed membership and validates file metadata; renames,
deletes, edits and changed exclusions invalidate entries. Sixteen bounded read
workers avoid upstream's unbounded Promise fan-out. Raw reads are size-bounded;
changed or partial reads fail. Cache accounting limits retained source bytes
plus per-document overhead and can be disabled. It is not an exact heap cap.

This keeps configured read-only mode free of persistent mutations and improves
warm latency without a database, disk index, watchers or background processes.
It retains extra heap and still performs O(file-count) metadata work. We disabled
gray-matter's global cache because it is unbounded and caches before parse
success. Benchmark data and tradeoffs are in [BENCHMARKS.md](BENCHMARKS.md).

## ADR 008: Provenance and bounded uncertainty

Keep exact vault-relative paths and original one-based body source lines.
Evidence labels and dates require explicit note metadata or syntax; missing
dates are not synthesized from parser defaults or mtime. Explicit conflict keys
or source-path declarations preserve both sides as an atomic retrieval group;
limits/scope that prevent this are disclosed. Lexical scores are not confidence.

Output budgets include serialized metadata, diagnostics and excerpts. A long
note cannot consume the budget through unlimited passages. Expansion rereads the
current allowed note and rejects stale revision references. Malformed/oversized/
unavailable files produce sanitized incomplete-search diagnostics; successful
matches are never presented as an exhaustive scan after a skipped document.

## ADR 009: Separate capture proposals from unrestricted upstream mutation

Work-mode `write`, freeform `log` and multi-file rename are blocked, including at
the Vault boundary. Legacy behavior remains available only without work config;
tests explicitly distinguish that compatibility path. New `capture`, `review`
and `apply` tools compose with the existing retrieval and read tools. Capture
categories map to existing page types/folders, avoiding a second storage model
or rigid taxonomy. Existing notes use raw surgical edits rather than frontmatter
reserialization; source/meeting originals are append-only when identified.

Claude supplies semantic extraction, comparisons and uncertainty. Deterministic
code validates paths, project vocabulary, literal support, revisions, limits and
policy. Retrieval returns candidates before choosing an action; it cannot prove
semantic duplication or contradiction. No other AI service was introduced.

## ADR 010: Exact, sealed proposals and local confirmation

Read-only overrides all capture/approval/recovery writes. Deliberately enabled
writes default to review. Canonical request ids support retries; content/event/
evidence hashes and record markers prevent exact repeated captures while allowing
new information or verification. Full-content revisions bind raw UTF-8 bytes and
paths, independently of metadata cache signatures. Sources and candidate reads
are also checked before applying a proposal.

Public fingerprints bind before/after, source/target paths/revisions, expiry and
policy. HMAC seals using a private local key detect proposal/grant modification,
including recomputation of an ordinary public hash. MCP can inspect and apply,
but cannot grant approval. A separate terminal shows the full diff and requires
the operator to type its fingerprint. This is an operator workflow, not proof of
human identity against software with full same-user shell/filesystem access.
Deployment must enforce that client/OS boundary; no new security principal or
hosted approval service was added. Controlled automatic mode is explicitly
allowlisted and restricted to small literal, current source-supported create/
append operations without known risk signals.

Structured capture records bound their evidence/lifecycle annotations so nested
sections and inherited “Confirmed facts” headings cannot promote an AI
explanation into a confirmed project fact. Missing event dates stay missing;
capture timestamps and reported verification remain clearly distinguished.

## ADR 011: One-note commits, journaled maintenance and local recovery

An exclusive vault lock serializes Pamyat processes. Sealed proposals retain the
prior text before publication; history and a prepared journal are written first.
Same-directory flushed staging files publish via atomic rename for updates or
exclusive hard links for creates. Revision checks run again after staging.
Portable filesystem APIs cannot eliminate the final external-editor race; this
is not a fully transactional or power-loss-proven system. Multi-note changes
are restricted to separately reviewable/recoverable proposals.

Catalog, audit and lock-cleanup outcomes are separate from note publication.
Retries reuse audit ids and consumed receipts. Recovery only aborts unpublished
changes or repairs maintenance for known saved content. Unknown external content
is preserved and requires local acknowledgement; no blind rollback or deletion.
Dead locks are explicitly recovered only after the owner is proved absent, not
stolen by age. History export supports operator/editor recovery of accidental
updates. All bookkeeping stays under `.pamyat/capture` or the configured index/
log paths, without Git commits of actual vault contents. See
[CAPTURE.md](CAPTURE.md) for the final protocol and limitations.

## ADR 012: Session-loaded Claude skills and concise appended guidance

Choose a small local plugin with six skills: recall, learn, update-notes,
troubleshooting, work-log and wrap-up. Namespaced explicit commands coexist with
natural-language descriptions. There are no agents, hooks, scripts inside skills,
preapproved tools, external model calls or orchestration framework. Shared
retrieval/schema/capture/review references load only when needed. Skills describe
choices and use the existing MCP contracts; they do not implement matching,
deduplication, approvals, storage or recovery.

The launcher appends a compact work-memory prompt to the default system guidance;
it does not replace that prompt, edit user/repository CLAUDE.md files, or require
large per-repository instruction copies. Ordinary client instructions still load.
Project names, relationships, folders and policy remain in private server JSON.
Server guidance now says recall when useful and reuse sufficient context, rather
than suggesting a search before every answer. Its tool interfaces remain intact.

Compatibility was checked against official documentation on 2026-12-05:

- [Skills](https://code.claude.com/docs/en/skills): discovery descriptions,
  names/arguments, supporting references and plugin-root substitution.
- [Creating plugins](https://code.claude.com/docs/en/plugins/create): manifest,
  skills layout, namespaced invocation and session-only plugin loading.
- [CLI reference](https://code.claude.com/docs/en/cli-reference): plugin directory,
  appended prompt file and strict MCP configuration.
- [Persistent instructions/auto memory](https://code.claude.com/docs/en/memory):
  instruction scope and auto-memory controls.

These are documented mechanisms, not evidence that the actual client/model has
been exercised here. Claude CLI was unavailable; artifact validation, a fake-CLI
Windows launch and real MCP SDK traces are distinguished from manual acceptance.

## ADR 013: Explicit work activation with private install artifacts

`node dist/work-profile.js install` generates a private manifest, plugin snapshot,
session prompt, MCP file and PowerShell launcher outside the checkout. Installation
requires read-only configuration. Updates/removal verify owned paths/hashes and
refuse conflicting changes or junctions. Local config stays outside the generated
profile; global Claude files and actual work-laptop setup are untouched.

`Start-PamyatWork.ps1` uses `--plugin-dir`, `--append-system-prompt-file`,
`--strict-mcp-config` and `--mcp-config` for the existing `pamyat-work` server name.
It keeps the current repository and normal instruction sources, clears inherited
Pamyat vault/config overrides for the child, disables Claude auto memory for that
launch and restores caller environment. No resume/permission-override passthrough.
Strict MCP also excludes other configured MCP servers for this session. Managed
policy can reject this configuration; there is no bypass or fallback.

Existing user-scoped registration is compatible but is not session isolation: it
remains available to ordinary personal launches until the operator deliberately
removes/restricts it. Document that transition instead of silently editing global
config. Skills are not installed globally. Separate fresh personal sessions must
not resume work context. This is explicit activation, not separate OS/authentication
isolation or a guarantee against direct filesystem access by the client.
See [managed MCP](https://code.claude.com/docs/en/managed-mcp) for organization
constraints; [settings](https://code.claude.com/docs/en/settings) for precedence.

## ADR 014: Retain independent proposal review; measure scripted interactions

Keep the existing sealed one-note proposals and local terminal CLI. A work profile
provides a correctly quoted operator-command template; skills present exact paths,
rationale, risks, duplicates versus mutations, review/automatic status and outcomes.
An operator can inspect several proposals in one terminal, confirming each full
diff/fingerprint independently. A new batch approver would add another queue and
partial-review mechanism without eliminating necessary individual authorization;
it is disproportionate for this iteration. Claude must never execute approval,
emulate a terminal or access signing keys. Backend policy and read-only overrides
are unchanged. Chat approval never creates a receipt.

Workflow measurements use a deterministic fictional SDK client, with trusted local
approval simulated only by the evaluation/test harness. Tool responses are counted
as serialized UTF-16 characters and UTF-8 bytes; chars/4 is an estimate, not actual
Claude tokens/cost. Artifact/schema tests and these traces cannot establish real
model routing, synthesis or instruction compliance. Manual acceptance is documented
in [WORKFLOWS.md](WORKFLOWS.md); raw results in [WORKFLOW-EVALUATION.md](WORKFLOW-EVALUATION.md).

## ADR 015: Separate lexical candidates, ranking and sufficiency

Iteration 4.6 replaces the hard half-query admission gate with local BM25 over
cached heading/record windows. Small in-house stemming and synonym rules remain
auditable; identifiers/quoted phrases retain literal constraints. Ranking does not
establish truth. Weak candidates have a separate bounded response field, and
incomplete scans/conflict omissions remain explicit. No new dependency, persistent
index, database, model or network service is justified by the measured improvement.
FTS5 and Strata rankers remain benchmark-only components. See [the report](ITERATION-4.6.md).

## ADR 016: Explicit membership before inferred references

Managed-record Projects overrides page projects, which overrides configured
project folders, then title/section/body inference. Multi-project arrays and
existing unmigrated notes remain supported. Related-project expansion stays
explicit and bounded. These are relevance decisions, not access controls.

## ADR 017: Immutable contribution events in authoritative Markdown

Extend work_log with supplied task/event identities, known dates/status/attribution
and optional evidence/outcomes/learning/feedback/goals. Append progress events;
do not infer identity from prose or automatically merge semantic duplicates.
Enumerate every allowed structured record with deterministic pagination, revision
snapshot checks and legacy/malformed/unknown-date disclosure. Keep old plain logs.
No reporting workflow or aggregate accomplishment count is added. See [schema](CONTRIBUTIONS.md).

## ADR 018: Local review queue with individual sealed receipts

The measured per-command friction now justifies a small readline queue, superseding
ADR 014's decision to defer it. It reuses the existing proposal, revision, local
receipt, lock and recovery machinery. Each full diff requires its own exact
fingerprint choice; rejection persists and skip grants nothing. The queue writes
receipts only, and MCP apply revalidates each independent note. No batch approval,
web UI, agent authorization, atomic multi-note write or background process is added.

## ADR 019: Compact routing and conditional detail

Keep six skills and four shared references, reduce persistent duplication, and
remove configured legacy write/log and rename exposure. Upstream unconfigured
seven-tool behavior remains. The new read-only contributions tool makes nine
configured tools. Instructions remain guidance; backend validation remains strict.
Observable chars/4 and generated operator templates are reported separately from
actual model tokens, which have not been measured.

## ADR 020: Reviewed goal snapshots in authoritative Markdown

Reuse professional capture/category folders and sealed individual review. Goal
id/eventId identifies stable goals and append-only snapshots with explicit origin,
agreement, dates, status, criteria, milestones and supporting work. Unknowns remain
unknown; suggestions cannot automatically become agreed goals. Replacements bind
the referenced source and require independent updates for each note. No parallel
database, automatic classification or migration. See [schema](PROFESSIONAL.md).

## ADR 021: Complete professional inventories with conservative cutoff semantics

Factor the existing contribution scan/dedup collector for both old enumeration and
new aggregation; add exact source spans and retain mirror citations. Group identities,
not paragraphs/tickets. Separate period events from full-history status at the end.
Conflicts, unknown dates, inconsistent update chronology and unresolved attribution
are disclosed instead of guessed. Complete scans precede filters/pagination; cursors
bind revisions, registry and query. Compact rows cap detail while targeted evidence
pagination preserves every source. No top-k report inventory, model or persistent
index. Completeness covers allowed documented scope, not all actual work.

## ADR 022: Three conditional professional workflows; drafts by default

Add goals/progress/performance-review skills sharing one conditional reference,
retain all six engineering/capture skills, and expose one read-only professional
MCP tool. User-supplied templates remain conversation input rather than employer
criteria in source. Manager inventories withhold narrative by default, with private
evidence expansion when needed. Explicitly saved drafts use category report and
the existing review path, even under automatic policy. No send, scheduled report,
background worker, new frontend or automatic session capture. Persistent routing
grows by one short sentence; measured context costs are in [the report](ITERATION-5.md).
