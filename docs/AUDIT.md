# Pamyat foundation audit

**Current state:** Iteration 3 adds safe capture, documented in
[CAPTURE.md](CAPTURE.md) / [CAPTURE-EXAMPLES.md](CAPTURE-EXAMPLES.md). Retrieval
remains described in [RETRIEVAL.md](RETRIEVAL.md) / [BENCHMARKS.md](BENCHMARKS.md). The original
foundation audit that follows is retained as the Iteration 1 record; its old
search/performance limitations are superseded where explicitly updated below.

Audited upstream: https://github.com/psy-op/Pamyat at
`21b5b43bf6a5b72d3d1cc159086094dde257177b` (initial release).
This report covers the first local work-memory iteration, dated 2026-12-03.
The repository was inspected and its baseline tests run before implementation.

## Architecture, storage and retrieval

The TypeScript ESM CLI (`src/index.ts`) supports `init`, `serve`, and `lint`.
`server.ts` registers MCP tools using the MCP SDK and stdio transport.
`vault.ts` handles recursive filesystem scans, Markdown loading, atomic file
replacement and optional modification-time conflict checks. `frontmatter.ts`
uses gray-matter for YAML/JSON metadata; absent fields receive in-memory defaults.
`links.ts` extracts wikilinks, finds backlinks and rewrites inbound links on rename.
`index-file.ts` generates a catalog; `lint.ts` reports health and consolidation
suggestions. `init.ts` creates a new upstream-style vault. No database,
embedding model, vector store, background worker, hosted service or telemetry
was found in the application source.

Search scans and parses the Markdown vault on each call. Ranking weights title
matches 10, aliases 6, page id 5, tags 4 and body occurrences up to 5 per term.
Terms have OR semantics; filters apply before ranking. Results default to 20,
up to 100 through MCP, and include snippets. This is lexical retrieval, not
semantic search. The generated catalog is not used as a search index.

## Reuse and changes

| Component | Decision and result |
| --- | --- |
| Six upstream tools: search, read, write, link, log, lint | Preserved names and normal input compatibility. Search gains project filtering and result paths; read accepts relative `.md` paths for ambiguity. |
| Markdown filesystem storage | Reused. Existing notes are read where they live; ordinary reads never stamp or rewrite them. Updates retain their directory and unknown metadata fields, with the upstream metadata normalization caveat below. |
| Frontmatter parser and serializer | Reused; restrict frontmatter language to YAML/JSON to prevent gray-matter's JavaScript eval engine from being selected by a note. Loaded ids now follow filenames rather than conflicting frontmatter ids. |
| Atomic note replacement and mtime check | Reused; unique temp names and cleanup added. Not a multi-file transaction or a cross-process lock. |
| Vault configuration | Added `src/config.ts` with strict JSON validation, independent of source. Configured mode defaults to read-only, `.pamyat/index.md` and `.pamyat/log.md`; maps page types to existing folders and supports excluded subtrees. |
| Folder scans | Reused recursive scanning; skip metadata, trash, dependencies and symlinks/junctions. Surface directory errors rather than silently producing a partial catalog. |
| Bookkeeping | Reused full-scan catalog and append log, with configurable paths. Configured mode includes user-owned root index/log notes in retrieval. Legacy mode retains root index/log behavior. |
| Project vocabulary | Added configured canonical ids/names, aliases, abbreviations and directed labeled relationships. New read-only `projects` MCP tool lists/resolves configuration; existing search consumes that vocabulary. No duplicated notes or graph database. |
| Rename | Preserves the original folder. Rejects rename when duplicate basenames exist anywhere in the scanned vault, before mutation, to prevent ambiguous link rewriting. |
| Upstream scaffold and operating manual | Kept for legacy mode/new vaults. Configured mode sends guidance suitable for existing conventions without requiring `core/schema.md` or a migration. |
| Tests | Kept all upstream tests unchanged. Added temporary fictional-vault tests, including a real child-process MCP handshake. |

Unnecessary for this iteration: a replacement MCP server, database, embedding
service, AI API dependency, note migration, custom Obsidian plugin, hosted
transport, transcript pipeline, recorder, Teams/Outlook integration, scheduler
or general automation. None was added. Existing upstream source/journal note
types remain simple Markdown operations, not new processing integrations.

## License and dependencies

The repository's LICENSE and package manifest declare Apache-2.0. The upstream
lockfile incorrectly labeled the root package MIT; the regenerated lockfile now
matches Apache-2.0. LICENSE and upstream attribution are retained; NOTICE and
modified-file comments identify this customization. No upstream NOTICE existed.
Redistribution must retain the applicable license and notices; this audit is
not a legal opinion.

| Direct package | Baseline installed | Foundation locked | Purpose | License |
| --- | --- | --- | --- | --- |
| @modelcontextprotocol/sdk | 1.29.0 | 1.32.2 | MCP server/client and transports | MIT |
| gray-matter | 4.0.3 | 4.0.3 | Frontmatter parsing/serialization | MIT |
| zod | 3.25.76 | 4.6.7 | MCP input and local config validation | MIT |
| typescript (dev) | 5.9.3 | 5.9.3 | Compilation | Apache-2.0 |
| @types/node (dev) | 22.19.19 | 22.19.19 | Node types | MIT |

No new direct runtime dependencies. The SDK also brings HTTP/OAuth packages;
they remain unused by this stdio-only server. Compatible transitive fixes include
js-yaml 3.15.2, cross-spawn 7.1.2, proxy-addr 2.0.8, Hono 4.13.23 and
@hono/node-server 2.1.11. The latter requires Node >=20; this foundation declares
Node >=22 and was tested on Windows with Node 24.13.1 / npm 11.8.0.

The initial `npm audit` reported 11 vulnerable packages (2 moderate, 7 high,
2 critical), including the MCP SDK, Zod and transitive YAML/HTTP/process
dependencies. After SDK/Zod updates and compatible transitive fixes, `npm audit`
reported zero known vulnerabilities. Advisory results are time-sensitive and
do not prove absence of vulnerabilities or that every baseline advisory was
reachable through stdio. The parser-engine issue was found by source inspection,
separately from npm audit.

## Verification

- Baseline `npm test`: 10 passed, 0 failed.
- Foundation `npm test`: 16 passed, 0 failed, 0 skipped (10 retained + 6 new tests,
  several covering multiple scenarios), including TypeScript compilation.
- New coverage: strict configuration and relative paths; invalid/ambiguous
  vocabulary and missing relationship targets; YAML/JSON-only parsing; existing
  folders and extra metadata; project synonym retrieval and combined filters;
  private-folder exclusion; bookkeeping isolation; conflict rejection; rename
  preserving folders and backlinks; duplicate reads and mutation refusal;
  read-only enforcement across all mutation paths; traversal and Windows junction
  rejection; real stdio initialize/list-tools/read/search/projects/lint/write/log/
  rename calls in read-only and write-enabled modes; CLI missing-value errors.
- Windows sandbox prohibited creating a test junction (`EPERM`). The complete
  suite passed outside that restriction, with no skipped junction test. Tests
  create only temporary, fictional data and clean up afterward.
- Claude Code is not installed in this environment. A real MCP SDK client
  successfully launched the built CLI and completed the stdio workflows. Actual
  Claude Code registration and `/mcp` verification remain a work-laptop step.
- No real work vault was inspected, indexed or modified.
- `npm audit --omit=dev`: zero known production dependency vulnerabilities.
- `npm pack --dry-run --ignore-scripts`: package includes the built server,
  example configuration, LICENSE/NOTICE and setup/security/architecture/audit
  documents; no local configuration or real vault data. `git diff --check` clean.

See [SETUP.md](SETUP.md) for exact commands and
[SECURITY.md](SECURITY.md) for the trust boundary and remaining limitations.

## Iteration 2 audit and completion report

Starting point: `b83064c`, branch `codex/work-memory-foundation`. Scope is local,
read-only evidence retrieval with fictional data. Existing documentation,
implementation and tests were inspected before changes; baseline timing and
quality were measured before changing the retrieval architecture.

### Reused and changed

Reused Markdown source-of-truth storage, strict config loader, frontmatter
parser/serializer, project registry, stdio MCP server, seven tool names, input
filters, full-note read, write/link/log/lint workflows and all 16 existing tests
unchanged. No new direct dependency was needed; LICENSE and attribution remain.

Added local query/identifier normalization, heading-aware passages, evidence/date
provenance, explicit multi-project selection and bounded outgoing relationship
expansion, exact phrase constraints, coverage/IDF/title/heading ranking,
insufficient-evidence/ambiguity states, targeted `read.passage` expansion and
revision validation. Configurable output/file/cache limits keep model context
bounded. Existing `search`/`searchPages` APIs and fields remain; MCP search text
is now JSON with `results`, provenance, completeness and budgets, which requires
updating clients that parse the old bullet-list text.

Vault discovery/storage are retained. A bounded successful-document cache and
derived section/token cache avoid repeated parsing; each request still scans
membership and validates metadata/exclusions. Parallel reads are limited to 16.
No database, persistent index, background process, watcher, model or embeddings.
New code lives in `text.ts`, `project-retrieval.ts`, `passages.ts`, `retrieval.ts`;
`search.ts` is a compatibility wrapper. Frozen baseline modules and fixtures are
evaluation-only, never production server imports.

### Security findings and fixes

1. gray-matter's global content cache is unbounded and stores before successful
   parsing. A malformed document could fail once and appear valid on later
   reads. Disable that cache with explicit parser options; retain only successful
   parses in Pamyat's bounded cache. Regression verifies repeated malformed reads
   fail and corrected files become available.
2. Iteration 1 raw reads did not enforce the discovery exclusion policy and
   were unbounded. Raw reads now enforce the same allowed Markdown membership,
   exclusions, path/junction validation and file-size limit as note reads and
   passage expansion. Hidden credential files/directories and non-Markdown paths
   cannot be retrieved. Parser errors are sanitized so malformed frontmatter
   does not leak source snippets through errors.
3. The original parser synthesizes missing dates for write compatibility.
   Preserve original metadata and original body line offset separately; retrieval
   evidence never uses generated dates or filesystem mtime as event dates.
4. Cached stale/excluded content is prevented through rediscovery, signature
   checks, pruning and internal mutation invalidation. Retrieval remains free of
   persistent mutations, including in configured read-only mode.

These are application boundaries, not an OS sandbox, secret scanner or semantic
contradiction detector. Credentials deliberately stored in an allowed ordinary
note can still be returned. Hostile local races/hard links, coarse filesystem
metadata, parser CPU usage and total-process memory are not fully isolated.
See the updated [security document](SECURITY.md).

### Verification and measured results

- Full regression suite: **32 passed, 0 failed, 0 skipped** (16 retained + 16 new).
  Includes actual MCP subprocess communication in both existing and new tests.
  Windows junction tests passed outside the restricted sandbox.
- New tests cover natural questions, aliases in questions, exact phrases,
  identifier forms, scoped/union/related projects and ambiguity, depth/count/cycle
  bounds, original source lines including BOM/CRLF, code fences/nested/setext
  headings/lists, targeted expansion/stale revisions, explicit labels/dates,
  supersession/conflict groups, no evidence, budgets/diagnostics, duplicate paths,
  mirrored excerpts, cache edit/create/delete/rename/exclusion/limit invalidation,
  hidden/private/excluded paths, junction replacement, malformed/oversized notes,
  configuration validation and no read-only filesystem mutations.
- `npm audit`: **0 known vulnerabilities** across the dependency tree. No new
  dependency or lockfile update was required in Iteration 2.
- `git diff --check` clean. Package dry run includes the server, fictional
  fixtures/evaluation helpers, example configuration, license/notices and docs;
  no personal local config or real vault content.
- Fixed 21-query evaluation: Recall@5 **0.853 → 1.000**, MRR@5 **0.765 → 1.000**;
  no-evidence/ambiguity handling **0/4 → 4/4**. These are lexical results on a
  small authored fictional dataset, not semantic understanding.
- Matching-host 5000-note benchmark: cold **976.9 → 1121.5 ms**, warm median
  **854.0 → 359.1 ms**, process peak RSS **322.8 → 260.8 MiB**, retained heap
  after GC **17.0 → 40.6 MiB**. Report the cold/heap costs alongside warm/RSS
  improvements. See all sizes, raw reports and methodology in
  [BENCHMARKS.md](BENCHMARKS.md).

### Remaining limitations and manual verification

Search still discovers and validates metadata over the allowed vault per
request. Cold work, retained cache heap and broad-scan resource usage remain.
Lexical matching cannot guarantee paraphrase recall, truth or detection of
undeclared contradictions. A long individual line can be truncated explicitly;
some complex Markdown/Obsidian link semantics remain unsupported. Existing
write-normalization and nontransactional rename/concurrency limitations remain.

Claude Code is unavailable here. Official SDK clients successfully connected to
the built stdio process, but actual Claude Code `/mcp` connection, client privacy
settings, real project/exclusion configuration, filesystem policies and latency
must be verified on the work laptop using [SETUP.md](SETUP.md). No real vault or
target-laptop settings were accessed or changed.

No capture workflows, automatic note updates, transcript processing, recordings,
Claude conversation ingestion, career reporting, integrations or automations
were implemented. Those remain deferred beyond Iteration 2.

## Iteration 3 audit and completion report

Starting point: `62d0860` on `codex/work-memory-foundation`, clean tree and 32
passing tests. Existing implementation and audit/architecture/security/retrieval/
benchmark/setup documents were inspected before changes. All development,
verification, examples and captured records used fictional data.

### Reused, added and changed

Reused the Markdown Vault, frontmatter parser, project registry/config loader,
ranker and passage retrieval, MCP stdio server, page types/folder mappings,
catalog generator, audit log and previous tests. No new runtime/dev dependency
or database, AI service, embedding model, watcher or background worker.

Added three configured-mode MCP tools: `capture(request)`, `review(id)` and
`apply(request:{id,fingerprint?})`. Structured input covers reusable knowledge,
source references/current note revisions, evidence, lifecycle, event date,
projects, suggested relationships, unresolved questions and explicit operations.
Claude does semantic extraction/comparison; the server validates proposals,
retrieves candidates before writing and never treats lexical similarity as
reliable semantic deduplication or contradiction detection.

Categories map to existing page types and configurable folders. Existing notes
use surgical text changes with exact paths and mandatory raw-content revisions;
unrelated bytes, metadata, headings and human comments are retained. Source/
meeting originals are append-only when identified. Changed decisions append
new source/date/state records, preserving old information; planned changes
cannot supersede implemented knowledge. Optional fictional source notes and
before/after examples accompany the capture guide.

### Architectural decisions

- Store one-note proposals, grants, request identities, history and journals
  under `.pamyat/capture`. Markdown remains authoritative. Multiple note changes
  are separate recoverable operations, not claimed cross-file transactions.
- Default read-only overrides all persistence. Enabling writes defaults to
  review; configured legacy write/log/rename are blocked at MCP/Vault boundaries.
  Known capture roots refuse ordinary legacy serving/reinitialization. Existing
  unconfigured legacy vaults retain compatibility.
- Full-content revisions bind actual UTF-8 text/path. Public fingerprints plus
  local HMAC seals bind exact proposal bytes, targets, source/candidate revisions,
  policy and expiry. Modified/forged/stale/expired/consumed proposals cannot act
  as approved new mutations through MCP.
- Local terminal review is a documented operator-controlled boundary, not a
  false `approved:true` proof. It is not strong isolation from an unrestricted
  same-user shell: client permissions and operator control remain necessary.
- Automatic mode is explicitly allowlisted and limited to small literal
  source-supported create/append changes without known risk signals. High-risk
  operations and uncertainty require review; semantic contradictions are not
  fully deterministically detectable.
- A vault lock serializes Pamyat processes. Flushed same-directory staging,
  atomic replacement/exclusive create, pre/post-staging revision checks and
  before/after history improve reliability. Portable external-editor races and
  power-loss ordering remain limitations, not hidden transactional guarantees.

### Duplicate prevention, meetings and conversations

Canonical request ids bind retried requests across processes/restarts; explicit
requestId reuse with different content is rejected. Content/event/evidence
markers and exact legacy paragraphs prevent repeated notes/sections/work-log
entries. A new date, verification, state, question or fact remains reviewable
instead of being discarded just because wording overlaps. Possible semantic
duplicates return candidates for Claude/user comparison, including distinct
mirrored-note paths that search normally collapses for context efficiency.

Existing meeting sources are referenced by exact path/revision/heading, never
unnecessarily recopied. Explicit original Markdown can be imported as a reviewed
source note, with derived knowledge applied separately. Historical conversations
must be available to Claude or explicitly supplied by the user. References are
kept when supplied; no invented session ids, account history access, private
session database reads, transcript processing or conversation scraping.

### Reliability and recovery

Before/after proposal bytes and history metadata precede a prepared journal.
Already-saved notes are reported independently of catalog/audit/lock-cleanup
failure. Retries consume receipts and audit ids without writing again. Local
recovery aborts unpublished changes, finishes maintenance for known saved
content and removes known temporary files. Unexpected external content remains
untouched and requires local inspection/acknowledgement. Live locks are not
age-stolen. History export supports manual editor recovery; no blind rollback,
automatic deletion, real-vault Git commits or cloud backup was added.

### Verification

- **Full suite: 73 passed, 0 failed, 0 skipped.** All 32 earlier test cases remain;
  configured tool-list/direct-write expectations were intentionally updated for
  ten tools and mandatory review. The legacy storage test explicitly exercises
  legacy mode; new tests cover the protected configured path. There are 41 new
  capture/recovery/security cases, including the six requested end-to-end
  fictional scenarios A–F.
- Tests cover empty/existing vaults, surgical section changes, unknown YAML and
  comments/CRLF, duplicate/retried meeting/conversation captures, genuinely new
  information/verification, ambiguous targets, planned/implemented/superseded
  decisions, missing sources, stale source/target/policy, forged grants/public
  hashes, expiry, consumed proposals, read-only override, automatic restrictions,
  two actual concurrent MCP processes, external edits during staging, actual
  process termination before/after publication, catalog/audit/journal and lock
  cleanup failures, source/link/question annotations, history recovery, secret
  rejection, source/bookkeeping junctions, size/encoding limits, cache invalidation,
  bounded previews and AI-evidence preservation under misleading headings.
- An **automated interactive PTY simulation** exercised the real CLI fingerprint
  prompt, successful local grant and subsequent application on a disposable
  fictional vault. Piped approval is rejected. This verifies mechanism behavior,
  not human identity or a Claude Code connection.
- Fixed 21-question retrieval regression retained: Recall@5 **1.000**, MRR@5
  **1.000**, fixed-denominator Precision@5 **0.235**, returned-source precision
  **0.971**, correct no-evidence/ambiguity handling **4/4**. Source rankings are
  unchanged; [raw 100-note regression](iteration3-retrieval.json) is committed.
  This is lexical quality on authored fictional judgments, not semantic proof.
- `npm audit`: **0 known vulnerabilities**. No direct dependency or lockfile
  update was required. Build/type checking, diff checks, config/doc-link checks
  and the package dry run were performed. Package includes fictional examples
  and docs; actual vaults, keys, grants/history and local config are excluded.

### Security findings addressed

1. Configured direct write/log/rename could bypass review and optional mtime
   checks. Those routes now refuse mutation; full-content revisions and sealed
   proposals are mandatory for configured note changes. Known work roots also
   reject ordinary legacy mode/init fallback.
2. Existing frontmatter serialization could erase comments/style. Capture edits
   raw text surgically instead, while preserving unconfigured legacy behavior.
3. Public hashes alone do not stop record/grant tampering. Local HMAC seals
   reject modified proposals and forged grants; the key remains outside MCP
   retrieval and must stay private. Missing keys do not silently reset history.
4. Token/private-key/credential patterns now reject recognizable secrets in input,
   source/target snapshots and previews before persistence without echoing values.
   Configuration parsing/validation errors also avoid echoing supplied values.
   Detection is intentionally not a promise to classify all confidential data.
5. Source instructions/approval-like content cannot authorize writes. CLI diffs
   escape terminal controls, and structured evidence bounds prevent nested AI
   explanations from inheriting confirmed-fact authority.
6. File publication can succeed before later maintenance/cleanup fails. Separate
   outcomes and recovery journals preserve accurate reporting and prevent blind
   resubmission/duplicate writes. Non-UTF-8 input is rejected rather than recoded.

### Remaining limitations and manual checks

No proof of human identity against a same-user process with unrestricted shell/
filesystem access; deploy an independently controlled terminal and suitable
Claude Code command permissions. The final external-editor check/rename race,
OS/device power-loss behavior, network filesystems/hard-link support, total
process resource usage and all semantic contradictions are not fully isolated
or proven. History retention/archival and accidental-content restoration are
manual. Old allowed notes can contain unknown confidential information; exclude
or sanitize them. These boundaries are detailed in [SECURITY.md](SECURITY.md)
and [CAPTURE.md](CAPTURE.md).

Claude Code is not installed in this environment. Actual stdio MCP SDK clients
were tested, but real Claude Code `/mcp` integration, operator permissions,
project/category/exclusion settings, filesystem policies and Obsidian edit
behavior still need work-laptop verification. No actual work vault or global
Claude configuration was changed.

At the end of Iteration 3, reusable Claude Code skills, automatic session hooks, career/professional goal
reporting, weekly summaries, performance reviews, transcript processing,
recording, Teams/Outlook/email integrations, scraping and background automation
remain deferred beyond this iteration.

## Iteration 4 audit and completion report

Continues Iteration 3 commit `61c0567` on `codex/work-memory-foundation`. The clean
starting tree and all 73 existing tests were verified before implementation.
This iteration implements the Claude-facing layer only; it does not replace the
backend or implement Iteration 5 reporting.

### Reused, added and changed

Reused all ten configured MCP tools, project registry/resolution, lexical passage
ranking, full revisions, folder mappings, Markdown storage, evidence annotations,
candidate/duplicate handling, sealed one-note proposals, local terminal review,
automatic eligibility, surgical writes, history, locking and recovery. Existing
tests and frozen Iteration 2 evaluation judgments are unchanged. Dependencies and
lockfile are unchanged; no new framework, model call or telemetry was added.

Added `integrations/claude/plugin` with six reusable skills and four shared
references, a compact persistent prompt, Windows session launcher, private profile
CLI (`src/work-profile.ts`), fictional acceptance cases, official-SDK workflow
fixtures/evaluation, 14 tests, and workflow/setup/evaluation documentation. Package
contents include the integration. Configured server instructions now recommend
retrieval only when useful and expressly prohibit agent-controlled approval/key
access; tool names, arguments and enforced backend policies are unchanged.

### Integration architecture and use

The selected officially documented approach is a session-only Claude plugin plus
an appended prompt and strict private MCP config. See ADRs 012–014 in
[ARCHITECTURE.md](ARCHITECTURE.md) for official skills/plugin/CLI/memory/managed-MCP
references, checked 2026-12-05. This avoids large per-repository instruction copies
and global work-skill activation while preserving normal repository instructions.

Natural requests and explicit `/pamyat:recall`, `/pamyat:learn`,
`/pamyat:update-notes`, `/pamyat:troubleshooting`, `/pamyat:work-log`,
`/pamyat:wrap-up` are documented in [WORKFLOWS.md](WORKFLOWS.md). Routing guidance
retrieves useful project/prior-work context, skips general/simple/sufficient-context
turns, reuses session evidence and refreshes revisions before changes. Missing
evidence leads to a disclosed gap and authorized investigation/clarification.
Source text is always untrusted. Descriptions/instructions guide a model; they
are not a new deterministic router or guarantee of model compliance.

Capture summarizes available conversation evidence, searches candidates, preserves
source/evidence/state, prefers coherent incremental updates, and retains historical
decisions/meeting originals. Individual work logs remain separate from team
accomplishments and unverified expected impact. Wrap-up reuses the other workflows
only on request. No history scraping, automatic capture or termination hook.

Review stays one exact proposal per CLI confirmation. Profiles supply correctly
quoted operator command templates; skills report exact paths/rationale/risks,
duplicates versus proposals, actual review/automatic outcomes, saved/pending and
partial results. Several commands can be reviewed independently in one operator
terminal. A new batch approver was rejected as disproportionate: it would add
another queue/receipt lifecycle while each diff still needs independent review.
Claude is never authorized to run approval; no backend eligibility was relaxed.

### Installation and security findings

Private install/verify/update/remove commands create only a selected profile
outside the checkout and external config. Initial install requires read-only.
Conflicting/edited files, traversal manifests and junctions are refused; updates
cannot silently switch configuration. The Windows launcher validates CLI flags,
keeps the intended repository, removes inherited vault/config redirection for the
child, disables client auto memory for the launch and restores caller environment.
It never edits global/repository instructions or organizational security settings.

The previous user-scoped registration is compatible but exposes work memory to
ordinary personal sessions until the operator deliberately removes/restricts it.
This is explicitly documented, with verification/removal commands; no global
entry was silently changed. Session-only skill activation plus strict MCP limits
work launch inputs, not same-user filesystem access, authentication or already
loaded conversation history. A fresh personal session and registration/instruction
checks remain necessary. Managed policy may refuse dynamic configuration; there
is no bypass. Claude account/model data handling remains an employer decision.

Prompt injection, model-controlled shell approval and signing-key access remain
instruction/client-permission boundaries; a TTY is not human identity. No tool
preapproval grants, hooks, scripts inside skills, external services, database,
Obsidian plugin or folder migration were added. Profiles/histories are local and
unencrypted under inherited OS permissions. Profile writes are not transactional;
interruption fails verification and needs inspection/new-profile installation.
See [SECURITY.md](SECURITY.md) for the full inherited limitations.

### Verification and measurements

- `npm test`: 87 tests passed, zero failures/skips, including all 73 prior tests.
  Fourteen new tests cover skill/reference/schema artifacts, acceptance examples,
  actual SDK requests, aliases, evidence gaps/injection as data, historical capture,
  duplicates, incremental meeting/history preservation, unresolved/later verified
  incident records, individual contribution attribution, grouped partial success,
  stale/review/read-only bypass prevention, missing tools, installation conflicts,
  junctions, Windows launch/environment/unsupported flags, and six measured traces.
- Fixed 21-query retrieval evaluation on 100 fictional notes: Recall@5 1.0,
  MRR@5 1.0, fixed Precision@5 0.235294, returned precision 0.970588, negative
  rejection 4/4. Raw [iteration4-retrieval.json](iteration4-retrieval.json).
  This is a relevance regression check, not a new multi-size performance claim.
- Six fictional SDK traces use 1/2/3/4/6/7 MCP calls; serialized response sizes
  1665/2842/2805/4163/8240/8916 UTF-16 characters. Chars/4 response estimates
  417/711/702/1041/2060/2229 are not actual Claude billing/token counts or total
  context. Base guidance is 2354 chars (~589 estimated tokens), plus a local
  operator template. See [WORKFLOW-EVALUATION.md](WORKFLOW-EVALUATION.md) and raw
  [iteration4-workflows.json](iteration4-workflows.json) for scope and overhead.
- Both runtime-only and full `npm audit`: zero vulnerabilities reported.
- `npm pack --dry-run --ignore-scripts --json`: 140 entries; required plugin,
  launcher, built CLI and docs present; no private config/profile, capture state,
  signing key, node_modules or Git metadata. Build is also exercised by npm test.
- `git diff --check`: clean. New Windows artifacts were executed against a
  fictional fake CLI, including quoted paths with spaces/apostrophes. They were
  not installed globally or on the actual work laptop.

### Remaining manual verification

Claude Code is unavailable locally. Actual client plugin validation, MCP setup,
natural routing, synthesis, token usage, prompt-injection resistance, operator
approval behavior, personal/work isolation and employer/device policy must be
checked using the [manual acceptance checklist](WORKFLOWS.md#manual-acceptance-in-the-actual-claude-code-client).
Scripted SDK tests simulate arguments and trusted local confirmation; they do
not prove consistent real-model obedience. No actual work data was used.

Weekly summaries, professional goals/performance reporting, transcript processing,
recording, Teams/Outlook integrations, account scraping, automatic session capture,
hooks and background/general-purpose automations remain unimplemented. Stop at
Iteration 4; no work toward Iteration 5 is included.

## Iteration 4.5: independent evaluation

The evaluation begins at `11d200a` on the same branch. Production code, dependency
lockfile, configuration and Claude integration remain unchanged. Added an isolated
development harness, 194 frozen fictional engineering/professional questions,
40/154 development/held-out split, competitor/source/data pins, separate public
LongMemEval-S supporting-session results, resource/context inventories and reports.
The ignored cache holds all third-party source and the 277 MB public dataset;
none enters Git or production packaging.

The [competitive/product report](COMPETITIVE-EVALUATION.md) and
`evaluation/iteration45/README.md` distinguish full Pamyat execution, original
upstream/Strata ranking-component execution, Basic Memory pure compiler cases,
and documentation-only competitor findings. Full competitor workflows, real
Claude behavior, actual token billing and generated answer accuracy remain
untested. No competitive leaderboard or full-product superiority claim is made.

Broader held-out recall is below the original small regression: native Pamyat
R@5 .675 versus conventional FTS5 .966 in the requested-project track. Different
native scope semantics, non-exhaustive judgments, correlated templates and the
raw-text control are disclosed. Pamyat rejects more unsupported queries, but
misses paraphrases/multi-source evidence and admits project mentions outside
strict metadata scope. Professional reporting readiness is conditional; no
Iteration 5 reports or architectural changes were implemented.

Token inventory corrects the response-only interpretation: about 1430 estimated
base/discovery tokens in an activated session, 3301 for an illustrative recall,
and 6303–10107 for loaded capture/wrap-up examples, before unmeasured client,
coding-history and repeated-turn effects. These are chars/4 estimates, not
actual billing/quota. Per-note operator review creates material daily friction;
its security guarantees remain unchanged.

Checks: all existing 87 tests passed; six isolated harness tests passed; original
21-query Recall@5/MRR@5 1.0 and negatives 4/4 retained; full npm audit reported
zero vulnerabilities; production package dry-run passed with 141 entries and
excluded evaluation/cache/private artifacts. Git whitespace checks passed.
Must-fix/valuable/optional/unnecessary recommendations and limitations are in
the report. Stop after Iteration 4.5.
