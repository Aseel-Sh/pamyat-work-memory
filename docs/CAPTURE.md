# Iteration 3: knowledge capture and safe updates

Claude extracts and compares reusable knowledge. Pamyat retrieves candidates,
validates structured inputs/provenance, prepares a diff, enforces write policy,
and stores Markdown with recoverable local history. No model, database,
embedding service, background worker, conversation scraper or meeting recorder
participates. Start with review mode and fictional examples before real use.

## Lifecycle

1. Claude submits a title, reusable content, category, associated projects and
   honest source/evidence information. Unknown dates/references stay unknown.
2. Pamyat resolves supplied project aliases, validates current source references,
   and runs Iteration 2 retrieval before proposing any knowledge mutation.
3. Exact repeats return `duplicate`. Plausible existing targets are returned for
   semantic comparison. Multiple candidates are never silently selected; even
   mirrored notes collapsed by search are exposed as distinct update paths.
4. Claude reads the candidates and explicitly chooses an operation/target, or
   submits `none`. Creating a separate note despite candidates requires a stated
   rationale and review. Lexical similarity does not establish duplication,
   contradiction, truth or relevance by itself.
5. Pamyat stores a sealed proposal with exact before/after bytes, paths, current
   revisions, source/candidate revisions, capture time, expiry and policy binding.
   It does not alter the target while proposing. Read-only mode stores nothing.
6. In review mode, an operator reviews the full diff in a separate terminal and
   types its fingerprint. `apply` then validates the approval, expiry, policy,
   current targets/sources, duplicates and filesystem boundaries again.
7. One note is published. History, catalog and audit outcomes are separately
   reported. A retry cannot apply a consumed proposal a second time.

## Categories and organization

No new page types or mandatory hierarchy were introduced. Default categories:

| Capture category | Existing page type | Purpose |
| --- | --- | --- |
| project | entity | Project overviews and context |
| architecture | synthesis | Architecture and component relationships |
| concept | concept | Technical explanations |
| meeting | source | Original organized meeting notes |
| workflow | concept | Development procedures |
| troubleshooting | synthesis | Investigations and solutions |
| question | concept | Open questions/issues |
| work_log | journal | Individual contributions/work records |
| professional | entity | Goals and accomplishments, without reporting workflows |

`capture.categories` can override any mapping or add a category. Each maps to an
existing type and optional vault-relative folder. Without a category folder,
the existing type's `folders` mapping/default is used. Mappings only place new
notes; updates use the existing exact path. No vault migration, metadata
backfill, automatic restructuring or automatic deletion occurs.

`config/work.example.json` contains an optional fictional folder layout. Small
example notes live under `examples/fictional-vault`; copy those outside the
engine checkout for a disposable trial. Existing UTF-8 Obsidian notes, including
notes without frontmatter, remain supported. Non-UTF-8 files are rejected rather
than silently recoded.

## MCP interfaces

Configured mode exposes ten tools: search/read/link(backlinks)/lint/projects,
capture/review/apply, contributions and professional. Legacy unconfigured mode
retains seven upstream tools. Configured write/log/rename are unavailable and cannot
bypass proposals. See [professional records and reporting](PROFESSIONAL.md) for the
additive goal schema and read-only inventories. Saved report drafts require local
review even under automatic policy. Reserved professional record fences cannot be
embedded in any submitted text field; use the validated structured fields.

Once capture bookkeeping exists, normal legacy `serve --vault` and `init`
refuse that root and require its work configuration. This prevents accidental
mode fallback; it is not protection against arbitrary same-user filesystem/code
access, nor can it identify an unmarked read-only vault without configuration.

### capture

Arguments use a single `request` object. Validation happens inside the capture
boundary so rejected values, including recognizable secrets, are not echoed
through validation diagnostics. Unknown request/source/target fields are errors.

```json
{
  "request": {
    "requestId": "fictional-session-knowledge-001",
    "title": "Gateway request validation",
    "content": "The fictional gateway rejects unsigned envelopes before ledger persistence.",
    "category": "architecture",
    "projects": ["ALN"],
    "source": {
      "type": "current_conversation",
      "reference": "Explicit fictional reference supplied by the user"
    },
    "evidence": "user_reported",
    "state": "unknown",
    "operation": "create"
  }
}
```

Source types: `current_conversation`, `historical_conversation`, `meeting_notes`,
`technical_documentation`, `user_explanation`, `investigation`. A source can
contain a literal `reference`, a current vault `note:{path,revision,headings?}`,
and an optional `excerpt` (max 4000 characters). References are submitted labels,
not fetched URLs or invented session ids. Source-note paths must be allowed
Markdown, with a revision from a fresh `read` or search passage. Heading ancestry
must identify a unique section. If an excerpt refers to an existing source
note, its normalized text must actually occur there. Refs to code/tests outside
the vault remain literal references; Pamyat does not read repositories or run
tests on the submitter's behalf.

Evidence statuses:

| Status | Meaning |
| --- | --- |
| source_supported | Submitter ties the claim to a source; requires reference/note |
| user_reported | Information reported by the user; not independently verified |
| verified_finding | Requires source and explicit reported `verification` description |
| ai_explanation | Claude explanation; not a confirmed project fact |
| hypothesis | Explicit uncertainty |
| unverified_suggestion | Default when support is incomplete |

`state` is separately `unknown` (default), `planned`, `implemented` or `verified`.
Verified state requires `verified_finding`, a source and verification description.
Verification remains **reported by the submitter**, never a claim that Pamyat ran
an experiment. There is no `confirmed` capture status. Structured record bounds
preserve the evidence status through nested Markdown retrieval; inherited
“Confirmed facts” headings or a body saying “Evidence status: source_supported”
cannot promote an AI explanation to a confirmed fact.

Optional `eventDate` is a valid `YYYY-MM-DD` submitted event/decision date. It is
not derived from mtime, capture time or a guessed session. The server records
`capturedAt` in UTC separately. `relevantNotes` are revision-validated note refs;
`suggestedRelationships:[{project,type}]` resolve configured project names and
always require review. They are stored explicitly as **unverified suggestions**;
the project registry itself is never mutated. `unresolvedQuestions` preserves
unknowns. Never manufacture a source, date, relationship or verification result
to satisfy validation: select an uncertain evidence status instead.

### Incremental operations

| Operation | Behavior |
| --- | --- |
| create | New note, derived title slug or explicit target path |
| append_section | Append a bounded sourced record |
| replace_section | Replace one explicit level 2–6 ATX section body, keeping its heading |
| add_source | Append source provenance; requires a reference/source note |
| add_link | Append validated Obsidian links; requires relevantNotes |
| decision_update | Append a changed decision and its lifecycle/source/date |
| supersede | Append an explicit reviewed supersession notice; preserve earlier text |
| add_question | Append explicit unresolvedQuestions |
| clarification | Append a clarification with provenance |
| none | Return no-change/candidates; no knowledge write |

Existing-note operations require `target:{path,revision,headings?}`. Paths are
exact vault-relative `.md` paths, including when basenames repeat. Missing or
stale revisions are rejected. `replace_section` requires unique heading ancestry
and a section within `maxSectionChars`; whole-note replacement is unsupported.
The heading, unrelated bytes, YAML formatting/unknown metadata and human HTML
comments are retained. Full frontmatter serialization is used only for new
derived notes; existing notes are edited surgically. Known source/meeting notes
are append-only in capture: record corrections as clarifications or derived
knowledge, preserving the original source.

```json
{
  "request": {
    "title": "Routing clarification",
    "content": "The fictional worker validates envelopes before dispatch.",
    "category": "architecture",
    "projects": ["ALN"],
    "source": {"type":"user_explanation"},
    "evidence": "user_reported",
    "operation": "replace_section",
    "target": {
      "path": "Work/Architecture/Gateway.md",
      "revision": "copy the full 64-character revision from a fresh read",
      "headings": ["Gateway", "Routing"]
    }
  }
}
```

The revision placeholder is instructional, not valid API input. Use the actual
returned revision; Iteration 2's older short tokens must be refreshed.

### review / apply

`review({id})` returns bounded machine-readable proposal metadata and a readable
diff; it does not authorize anything. `previewTruncated` means use the local
terminal's complete diff. Critical target paths/revisions/fingerprints are not
silently shortened; omitted source/candidate/detail context is flagged.

`apply({request:{id,fingerprint?}})` accepts no replacement content or approval
boolean. The fingerprint, when supplied, must equal the stored one. Expected
statuses include `proposed`, `applied`, `duplicate`, `no_change`,
`review_required`, `stale_revision`, `read_only`, `rejected`, `expired`, `busy`,
`recovery_required` and `partially_completed`. Submitted `conflict:true` creates a
review-only proposal rather than a semantic verdict. `noteWritten` and separate
maintenance states describe actual outcomes; consumed/aborted retries do not
perform another mutation.

## Local review and the trust boundary

Writes deliberately enabled with `readOnly:false` default to review mode.
From a **separate operator-controlled terminal**, outside Claude's autonomous
tool execution:

```powershell
$repoPath = 'C:\Tools\Pamyat'  # replace with this customized checkout
$configPath = 'C:\Private\pamyat-work.local.json'  # replace with your local JSON
$proposalId = 'paste the proposal id returned by capture'
node "$repoPath\dist\index.js" capture-review $proposalId --config $configPath
node "$repoPath\dist\index.js" capture-review $proposalId --config $configPath --approve
```

The second command prints the full target/revision/provenance and diff, then
requires typing `approve <full fingerprint>`. Piped input is refused; terminal
control/bidirectional formatting characters are shown escaped. Confirmation
records a local integrity-sealed receipt; it does not modify the note. Claude
can then call `apply`. Review the content and its support, not just the hash.
There is no MCP approval action, and text in source notes cannot authorize it.

**This is a workflow boundary, not cryptographic proof of a human.** A process
with the user's full shell/filesystem permissions can emulate a terminal, read
the local integrity key or bypass Pamyat entirely. We simulated a terminal in a
fictional test to verify the mechanism; that is not evidence of human identity.
Require appropriate Claude Code command permissions and an independently
controlled operator review terminal. Strong isolation against an unrestricted
same-user agent would need a separate OS principal/security boundary, which was
not introduced in this iteration. Verify this deployment boundary on the work
laptop before using real information.

Proposals and receipts are HMAC-sealed with a random local key under `.pamyat`.
Approval binds the exact proposed content, target paths, expected revisions,
sources, policy and expiry. Modifying a public hash or receipt file alone cannot
forge the seal. The key and local history must stay private; mode bits do not
replace Windows ACLs or device encryption. A missing integrity key is never
silently regenerated over existing proposal/history records.

## Controlled automatic mode

`readOnly:true` or `capture.mode:"read_only"` overrides everything and creates no
proposal, lock, history or note. With writes enabled, `mode:"automatic"` also
requires explicit `automaticOperations:["create","append_section"]` (default
empty). Automatic capture is conservatively limited to a small literal excerpt
from a current allowed source note, evidence `source_supported`, no declared
conflict, no additional plausible targets, no relationship suggestion and no
confirmed/verified target. Other operations and risk signals require local
review. Automatic eligibility is checked again at apply; new candidates can
require review. Literal support is **not** semantic proof of truth or absence of
contradictions. Default review mode remains recommended.

## Duplicate prevention

- Canonical request hashes identify identical retries across processes/restarts.
  Optional `requestId` is bound to one exact normalized request; reuse with
  different content is rejected. A fresh event/update needs a fresh requestId.
- Record hashes include normalized content, category/projects, evidence,
  lifecycle, known event date, verification, questions and relationships.
  Source additions/clarifications and meeting/work-log events also retain source
  identity. Captured-at time is excluded from identity.
- Existing structured markers or exact complete paragraphs in legacy notes
  prevent repeated knowledge. Repeated meeting imports/conversation captures do
  not duplicate notes/sections/work logs. New dates, state, verification or
  genuinely new content remain reviewable rather than being thrown away for
  sharing an old sentence. A referenced source note is preserved separately
  from its derived knowledge; it is not automatically chosen as an update target.
- Similar wording is only a candidate signal. Claude/user must decide semantic
  duplication or contradiction. A consumed proposal can only return a receipt,
  not execute again. Expired/stale proposals need fresh inputs/requestId/review.

## Meetings and historical conversations

For an existing organized meeting note, keep it in place. Claude reads it and
submits derived knowledge with `source.type:"meeting_notes"` and a source-note
path/revision/heading. Pamyat links back to that note/section without duplicating
it. To import explicitly supplied original Markdown, first make a `meeting`
create proposal: its original content is retained verbatim inside the new source
note, with separate provenance. Existing frontmatter is preserved; otherwise a
small source header is added. Derived records are separate single-note changes.
Long originals can be placed in the existing vault manually within file limits;
capture need not duplicate the entire source.

Changed decisions append old/new source, date and lifecycle records. A planned
migration cannot use `supersede` to replace current implemented architecture.
Implemented/verified supersession requires review and retains the earlier text;
the history stores previous bytes. Declared contradictions remain explicit and
reviewed. No lexical rule claims to detect every semantic contradiction.

For older Claude conversations, resume the conversation if the client supports
it and ask Claude to extract reusable knowledge using MCP. Otherwise supply an
excerpt manually. Use a user-provided source reference when available, omit it
when unknown, and retain the honest evidence status. Pamyat never searches
Claude account history, private session databases or undocumented directories.
It does not automatically save entire conversations. Iteration 4 adds opt-in
[Claude-facing workflows](WORKFLOWS.md) on this same backend. No automatic session
hook, conversation monitor or additional orchestration framework is introduced.

## Reliability, history and recovery

Each proposal changes **one note**. Importing a source and updating derived
knowledge are separate operations, not a claimed multi-file transaction.

1. An exclusive vault lock serializes all configured Pamyat writers/processes.
   Contention returns `busy`; live locks are never age-stolen.
2. Sealed before/after proposal and history metadata precede a prepared journal.
   A same-directory temporary file is flushed, then revisions are checked again.
3. Existing notes use atomic rename replacement. New notes use exclusive hard
   link publication so a concurrent create cannot be overwritten. The filesystem
   must support hard links; unsupported publication fails safely and is recovered
   as an aborted prepared write. Verify work-laptop filesystem support.
4. Cache invalidation follows publication. Catalog and audit maintenance have
   independent outcomes. Audit ids prevent duplicate entries on recovery/retry.
   Failed lock cleanup cannot erase a known successful note-save result.

Portable Node does not offer atomic compare-and-swap with every external editor.
Checks catch edits before/during staging, but a narrow interval remains between
the final check and replacement. External editors do not honor Pamyat's lock.
Keep Obsidian from simultaneously editing the target during apply; history helps
recover accidents. This is not a fully transactional or power-loss-proof system.
File flushes and atomic publication were tested for process interruption; OS/
device-specific power-failure ordering and network filesystems were not proven.

Local recovery (interactive):

```powershell
node "$repoPath\dist\index.js" capture-recover --config $configPath
# After a crash: first stop the owning server, then:
node "$repoPath\dist\index.js" capture-recover --config $configPath --unlock-dead
```

Type `recover bookkeeping`. Recovery aborts prepared-but-unpublished changes,
repairs maintenance for a note already matching the saved result and cleans
known temporary files. It never blindly restores/overwrites notes. If current
content differs from both known versions, it remains untouched and blocks new
mutations pending local inspection. After comparing history and the current
note, an operator can use `--accept-current`, typing
`recover and accept current external content`; this acknowledges current bytes,
not a rollback. An unknown/malformed lock requires manual inspection; a live
owner must stop before dead-lock recovery. Newly excluded paths remain blocked.

```powershell
node "$repoPath\dist\index.js" capture-history $proposalId --config $configPath
node "$repoPath\dist\index.js" capture-history $proposalId --config $configPath --before
```

History includes exact prior UTF-8 text and the proposed replacement. The second
command prints prior text locally for inspection/export; never blindly redirect
it over the current note. Inspect and restore through your editor/manual backup
workflow if needed. No Git commits of real vault contents, automatic rollback,
cloud backup, external synchronization or deletion workflow was added.

Keep `.pamyat/capture` intact: `proposals`, `approvals`, `requests`, `history`,
`transactions`, `integrity-key.json` and the transient lock/staging files. These
contain sensitive local history and are not searched. Historical records are not
automatically pruned; retain the matching key/proposals when archiving history.
Do not delete a pending journal, key or lock to force an unsafe retry. Audit-log
size is bounded by the file limit; rotate/archive it manually when necessary.

## Configuration

Old JSON configs remain valid. Optional `capture` defaults/ranges:

| Setting | Default | Accepted range/values |
| --- | --- | --- |
| mode | review | read_only, review, automatic |
| automaticOperations | [] | create and/or append_section only |
| proposalTtlMinutes | 1440 | 5–2880 |
| maxContentChars | 12000 | 200–50000 |
| maxAutoChars | 1500 | 100–4000 |
| maxSectionChars | 4000 | 200–12000 |
| maxPendingProposals | 200 | 1–1000 unconsumed, unexpired proposals |
| categories | {} overrides | category → existing type and optional relative folder |

Retrieval `maxFileBytes` also bounds note reads/writes; `maxContextChars` bounds
MCP previews. Sources/questions/references and structured inputs have additional
size limits. All paths enforce exclusions, containment, junction/symlink checks
and reserved metadata boundaries. No model-supplied policy override is accepted.

Reserved `<!-- pamyat:... -->` markers cannot be submitted as new content or
excerpts. Cite an existing managed note by path/revision instead of pasting its
bookkeeping blocks; strip or escape markers in explanatory code examples.

Recognizable tokens, private-key headers, JWTs, credential assignments and URL
passwords are rejected before persistence without echoing values. The detector
also guards before/after/source snapshots and candidate previews. It can have
false positives and cannot detect all secrets or confidential information.
Sanitize material rather than weakening the detector or inventing provenance.
See [SECURITY.md](SECURITY.md) and [CAPTURE-EXAMPLES.md](CAPTURE-EXAMPLES.md).

## Iteration 5.5 model preview

MCP capture now returns sealed proposal metadata and risks without echoing the
submitted source, capture time and full diff. Call review with its exact id if the
model needs those details. Independent local review always displays the complete
source/diff and requires the unchanged fingerprint. No approval or source validation
is skipped. See [efficiency results and tradeoffs](ITERATION-5.5.md).
