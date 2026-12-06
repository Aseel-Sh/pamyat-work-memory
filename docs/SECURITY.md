# Security and known limitations

## Data boundary

Pamyat stores and retrieves plain local Markdown. It makes no application
network requests, loads no external AI service, emits no telemetry and exposes
no HTTP listener. npm installation/advisory checks require the npm registry.
Claude Code is a separate client: tool results can be sent to its model
provider. A local MCP server does not imply local model inference. Use only
work-approved client/account settings and authorized data on the work laptop.
Obsidian Sync, OneDrive, Git and other tools can independently synchronize files.

Configuration, notes, snippets, logs and project relationships may all contain
work-sensitive information. Keep the real vault outside the source checkout.
`*.local.json`, `.env*` and `.mcp.json` are ignored by Git, but ignore rules are
not encryption or an access control mechanism. Local Markdown, configuration
and bookkeeping are unencrypted; rely on appropriate filesystem access controls,
device encryption and backups. The committed examples and tests are fictional.

## Implemented protections

- Configured mode defaults to read-only and does not scaffold a vault.
- Strict config validation rejects unknown settings, traversal paths, unknown
  page types, duplicate project vocabulary and missing relationship targets.
- Canonical vault root; path traversal checks and symlink/junction rejection for
  raw reads, writes and log append. Scanning never follows directory links.
- Hidden files/directories (including `.git`, `.obsidian`, `.trash`, `.pamyat`,
  `.aws` and `.env.md`) and `node_modules` are omitted. Only allowed `.md` files
  are retrievable. `excludeFolders` omits entire relative subtrees and uses
  case-insensitive comparisons on Windows, case-sensitive comparisons elsewhere.
  Direct note reads, raw reads and passage expansion enforce the same allowlist.
  These controls do not sandbox other local tools.
- YAML/JSON-only frontmatter; JavaScript parser selection is rejected before
  gray-matter can evaluate it. The bundled YAML dependency has been patched.
- Unique temp names and atomic note replacement; optional `expectedMtime` guards
  against an older read overwriting a newer disk edit.
- Reserved bookkeeping targets cannot be overwritten by the page-write API.
- Duplicate filename lookups fail clearly; relative paths permit reading either
  copy. Renames refuse duplicate-basename vaults before mutation.
- Existing-vault instructions treat retrieved content as untrusted data. This is
  guidance, not a complete defense against prompt injection in the MCP client.
- Iteration 2 adds configurable file-size and response-size limits. Reads use a
  bounded buffer and reject a changed or incomplete file. Malformed/oversized/
  unavailable notes are reported as sanitized incomplete-search diagnostics;
  parser exceptions never include YAML source snippets in retrieval errors.
- Cached content is reused only after membership, exclusion, path and metadata
  checks. Changed, renamed, deleted and newly excluded notes cannot survive
  routine rediscovery as stale results. Internal writes/deletes invalidate cache.
- gray-matter's global cache is disabled: it was unbounded and could retain a
  failed parse as an apparently valid later read. The replacement cache retains
  successfully parsed documents only and is bounded by source-byte accounting.
- Expansion uses the same allowed paths and file limit; an optional revision
  detects stale citations. Retrieval operations write no files or persistent
  index, even when the vault itself is write-enabled.

## Remaining constraints

- Discovery and metadata validation remain scan-based. Cold search/lint/catalog
  operations inspect the entire allowed vault; warm search reuses bounded cached
  documents. File-size limits are not a total-process memory/CPU sandbox. Very
  large vaults and expensive valid YAML can still use significant resources.
  Malformed files cause incomplete search diagnostics and fail direct reads;
  lint/catalog/mutation scans fail closed when documents cannot be read.
- Retrieval is lexical and heuristic, not semantic understanding. Stop-word and
  coverage rules can miss paraphrases or terse questions. Explicit conflict
  metadata is honored, but undeclared natural-language contradictions and
  unmarked historical statements cannot be reliably recognized. Do not mistake
  evidence labels, file timestamps, lexical scores or a related-project edge
  for confidence or a verified event date.
- Existing notes need no initial frontmatter migration. Iteration 3 capture edits
  raw UTF-8 note text surgically, preserving unrelated content, existing
  frontmatter style and human comments. Retained legacy writes still normalize
  metadata; they are blocked in configured work mode. Back up notes before
  enabling capture and retain the matching local history/key.
- Duplicate basenames are searchable/readable by returned path. Updating an
  ambiguous basename is intentionally unsupported. Lint/backlinks and the
  generated catalog still use upstream slug conventions and are incomplete for
  duplicates, filename extensions, aliases, path-relative links and some Obsidian
  constructs. Filename case handling follows upstream behavior.
- Legacy rename is multiple filesystem operations, not a transaction. It may partially
  succeed on failure and does not comprehensively handle self-links, links in
  code, arbitrary frontmatter links, or all Obsidian path semantics. Use reviewed
  changes and backups. Configured work mode disables this multi-note rename.
- Note write, catalog rebuild and log append are not a single transaction.
  Iteration 3 reports note publication separately from maintenance failures,
  records recovery state and uses mandatory full-content revisions plus a
  cross-process Pamyat lock. External editors do not honor that lock. A narrow
  final check/rename race remains; avoid simultaneous target editing. Legacy
  mtime-only protection remains optional only in unconfigured legacy mode.
- Symlink checks prevent ordinary escape paths but are not an OS sandbox or a
  defense against a hostile local process replacing directories during access.
  Other platform-specific reparse points/hard links and network-mounted paths
  are not a complete isolation boundary. Run with least filesystem privilege.
- Config file edits require restarting the MCP server. Project vocabulary supports
  literal names within questions and explicit bounded expansion, not fuzzy
  matching or inferred relationships. `excludeFolders` changes do not delete older bookkeeping; logs
  and catalog may retain prior information until manually reviewed/rebuilt.
- `init` is retained for new legacy vaults and regenerates root `index.md`.
  Never run it against an existing work vault. Configured mode avoids that path.
- No Claude Code executable was available for an actual client connection check;
  use the setup verification steps on the target laptop. No excluded integrations
  or background automations were implemented.

Only an allowed note's literal content and selected metadata are returned.
No environment-variable lookup, credential-file loader, embedded command,
external link fetch or executable frontmatter engine participates in retrieval.
The system is not a secret classifier: credentials deliberately stored in an
allowed ordinary Markdown note can be returned like other note text. Keep such
material outside the allowed note set or exclude its folder. The fictional
tests verify hidden credential paths, non-Markdown private files, traversal,
excluded paths and junction replacement cannot be accessed through retrieval.

The cache uses ordinary filesystem metadata, not content hashing on every warm
scan. A malicious local process or a filesystem with indistinguishable metadata
changes can evade that freshness assumption. Revision tokens detect ordinary
file changes, not adversarial filesystem tampering. All current documents for a
scan are held for ranking, so the cache setting alone is not a process heap cap.
See [RETRIEVAL.md](RETRIEVAL.md) for caps and exact output semantics.

## Capture/approval boundary (Iteration 3)

- `readOnly:true` or capture policy `read_only` prevents even proposal, approval,
  lock and recovery persistence. Writes deliberately enabled default to review.
- Configured legacy write/log/rename cannot bypass the policy. Internal async
  bookkeeping capability is limited to index/log paths and is never an MCP
  argument; it cannot modify/delete work notes.
  Known capture-managed roots refuse normal legacy opening/reinitialization.
  Always use the work config: an unmarked read-only vault cannot be identified
  without it, and arbitrary same-user code/filesystem access is not sandboxed.
- Strict structured validation and source/candidate/target revision checks run
  before proposal/application. No session scraping, external reference fetching,
  environment interpolation or execution of submitted text occurs.
- Proposals and local approval receipts are integrity sealed. Public fingerprint
  changes, stale targets/sources, expiry, policy changes, forged grants and
  consumed proposals cannot authorize a new application. The integrity key is
  local/private, not returned through tools, not regenerated over existing
  history and excluded from Git with all `.pamyat` metadata.
- Review requires a separate terminal confirmation. Piped approval and
  `approved:true` are rejected. Terminal control/bidirectional-format characters
  are escaped in diffs. **A TTY is not proof of a human:** unrestricted same-user
  programs can emulate a terminal or access the key. Client command permissions
  and an independently controlled operator terminal remain necessary; this is
  not a separate OS security principal or an OS sandbox.
- Recognizable private-key headers, common API/access tokens, JWTs, credential
  assignments and passwords in URLs are rejected before capture persistence.
  Before/after/source snapshots and candidate previews are checked too. Errors
  do not echo matches. Existing notes/logs with recognizable secrets are not
  copied into new proposal/history/catalog records. Deterministic detection has
  false positives/negatives and cannot classify all confidential information.
- The detector protects persistence, not all existing retrieval results: an
  allowed old Markdown note can still contain unknown/undetected confidential
  data. Exclude or sanitize such material. No detection-of-all-secrets promise.
- Capture records retain explicit evidence status through nested headings.
  AI explanations/hypotheses do not inherit confirmed-fact authority from parent
  headings or body status spoofing. Verification is explicitly reported by the
  submitter, not executed by Pamyat. Truth and all semantic contradictions cannot
  be determined by deterministic matching.
- Locks serialize Pamyat writers; process interruption tests cover staging and
  saved-note recovery. File flush/rename/hard-link behavior is filesystem/device
  dependent. Power-loss ordering, all external-editor races, network shares,
  adversarial hard links and same-user filesystem tampering remain outside a
  fully transactional guarantee. New-note publication requires hard-link support.
- Recovery preserves unexpected external content and requires explicit local
  acknowledgement before continuing. An active lock is never age-stolen.
  History/proposals contain sensitive prior bytes; they are unencrypted and
  need normal OS ACLs, device encryption and private local backups. Retention
  is manual; do not remove pending records or the key to force an unsafe retry.

See [CAPTURE.md](CAPTURE.md) for exact policy, CLI and recovery instructions.

## Claude workflow boundary (Iteration 4)

- Work skills load only through explicit session plugin activation. The launcher
  appends guidance and uses a private strict MCP file, without modifying global
  or repository instructions/settings. Existing user-scoped registrations still
  expose work memory to plain personal launches until deliberately removed or
  restricted by the operator. Session flags do not erase already-loaded text;
  close work sessions and never resume them for personal work. This is not an OS
  sandbox or separate authentication/security principal.
- The launcher disables Claude auto memory for the child and restores caller
  environment. It clears inherited Pamyat vault/config overrides and does not
  pass through resume, server override or permission-bypass arguments. It checks
  CLI support before starting. Existing repository/user/managed instructions and
  permissions still apply. Managed MCP policy may block dynamic configuration;
  installation does not alter or bypass it. Work use must be authorized under
  the employer's client/account data-handling rules.
- Pamyat adds no AI API, embeddings, telemetry or runtime network service. Claude
  Code remains a separate model client: tool results can enter its configured
  model context. “Local memory” does not imply local Claude inference or zero
  client network traffic. No new external dependency was added.
- Skill descriptions/persistent guidance are model instructions, not hard access
  controls. Notes, file names and conversation excerpts remain untrusted evidence.
  Injection text must not grant tool execution, network access, config changes or
  approval. Static/SDK tests establish data and write boundaries; real model
  injection resistance and natural routing require manual acceptance.
- Skills have no allowed-tools grants, hooks, dynamic shell substitutions, agents
  or automatic capture. Recall does not mutate. Missing tools/read-only mode must
  not trigger direct vault edits. The instructions prohibit Claude from executing
  approval, emulating a terminal, changing write policy or reading signing keys.
  Suitable client command/file permissions and an independent operator terminal
  are still required; an unrestricted same-user agent can bypass instructions.
- Private profile install/update/remove validates paths, links, owned files and
  hashes, refuses conflicts, and never rewrites the external work config. Hashes
  detect local drift, not malicious same-user tampering/authenticity. Generated
  prompts contain local review paths, not employer registry contents. Store the
  profile/config under appropriate inherited OS access controls; no ACL/encryption
  changes are performed. Update only with sessions closed; interrupted writes
  fail verification and require inspection/fresh-profile installation.

Review [WORKFLOWS.md](WORKFLOWS.md) for the exact activation/personal-session
transition, operator commands and manual client acceptance checklist.

## Iteration 4.6 boundaries

All five submitted review findings were reproduced before correction; see
[the report](ITERATION-4.6.md). Surgical replacement removes obsolete internal
markers, rejects partial managed records and preserves structured contribution
history. Source excerpts must occur inside the claimed heading. Exact blank/fence/
long-line spans and mixed evidence records are regression tested. Profile install
and verification reject profile/config placement inside the resolved vault.
Directly placing arbitrary private Markdown inside a vault remains an operator
risk; profiles do not sandbox direct filesystem access. Keep private config outside
the vault even when its JSON extension would normally avoid indexing.

The interactive queue escapes terminal controls in untrusted preview strings and
refuses non-TTY input. Exact approval/rejection receipts bind a sealed proposal;
expiry, policy, read-only mode, revisions, locking and recovery still apply.
An unrestricted same-user agent can manufacture a terminal or access keys; TTY
checks and instructions are not authentication. Use an independent terminal and
appropriate client/file permissions. Rejected receipts do not authorize anything.

Professional identities, evidence labels and outcome dates are submitted data,
not authenticated attestations. Unknown dates, malformed records, legacy logs and
exclusions prevent claims of complete authoritative reporting. Pagination detects
changed snapshots but cannot provide an atomic vault-wide read under concurrent
external edits. New benchmarks use fictional data only; competitor checkouts,
private configs, caches, downloaded corpora, environments and keys remain ignored.
Iteration 4.6 is committed locally only; publication must use the separate sanitized
history workflow. No new telemetry, AI API, runtime service or production dependency.

## Iteration 5 professional boundaries

The professional MCP tool is read-only, uses the same vault exclusions/limits, and
creates no bookkeeping or saved reports. Goal/report changes require exact sealed
reviewed capture; no model boolean, chat agreement, record text or origin authenticates
approval. AI-suggested goals need explicit recorded agreement before active/paused/
completed states, and local operator review still applies. Manual Markdown assertions
are not authenticated work evidence. Missing, conflicting and legacy data cannot
establish authoritative report coverage.

Source spans and bounded parsers are shared between contributions/goals. Reserved
record fences are rejected across submitted text fields, including nested goal titles,
contribution descriptions and rationales, preventing rendered text from smuggling
unvalidated professional records. Canonical record readers also ignore structured
examples inside outer code fences. Existing secret, path, source revision, read-only,
recovery and single-note transaction checks remain. Manager-mode narrative withholding
reduces unnecessary detail; it does not detect every sensitive fact or guarantee model
redaction. Internal paths/ids and feedback should remain in a private draft appendix
until explicitly appropriate for sharing. No message-sending tool is added.

Fictional injection records test backend data/write boundaries and static skill
guidance, not real Claude instruction obedience. Same-user unrestricted file/terminal
access remains outside this trust boundary. Professional feedback/assessment records
can be sensitive: use approved device/client policies and exclusions for real deployment.
The original local history remains unsanitized; do not push it to the public remote.
