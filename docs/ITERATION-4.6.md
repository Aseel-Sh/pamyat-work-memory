# Iteration 4.6: evidence-driven foundation improvements

Completed locally on `codex/work-memory-foundation`, based on development commit
`aeb9a28bbc277da173c7247c9171f31d7eea4c4c`. The sanitized public base remains
`eaf61b7a625419ead53eebdc543ede18f59bba76`. No push or Iteration 5 work is included.
The final local commit hash is reported in the completion message rather than a
self-referencing file. All new work data and projects are fictional.

## 1. Confirmed review findings

Each of the five supplied findings had a failing targeted test before correction.
None was disproven or silently deferred.

| Finding | Correction and evidence |
| --- | --- |
| C1 stale capture/end comments survived replacement | Remove obsolete internal comments while retaining human comments. Reject partial records and malformed boundaries; structured contribution history is append-only. |
| C2 excerpt could occur in a different source heading | Validate the literal normalized excerpt against the selected section, with full source revision checks retained. |
| C3 blank lines/indentation were trimmed or lost | Preserve parser body offsets and exact excerpt lines. Added fence/nested heading/long-line/partial-prefix cases, including a blank line before an oversized line. |
| C4 overlapping records yielded unqualified states | Add exact record spans and mixed-evidence disclosure; split retrieval windows at managed record bounds without changing surgical selectors. |
| C5 profile/config could be located inside the vault | Reject overlap at installation and again at verification after configuration changes. Existing symlink/junction safeguards remain. |

Tests are in `src/test/review46.test.ts` and `contributions46.test.ts`. Source lines
can be exact while the chosen excerpt still lacks all facts needed for an answer.

## 2. Retrieval and membership decisions

Reuse existing Markdown parsing, heading windows, cache invalidation, exclusions,
read-only behavior, conflict grouping, source revisions, evidence labels and budgets.
Replace the half-query/two-term admission gate with permissive candidate generation,
in-memory BM25 ranking, and a separate sufficiency heuristic. Small auditable
stemming and technical synonym groups improve some paraphrases with no model,
persistent database or new dependency. Exact quoted phrases stay literal. Weak
candidates are bounded to two, outside `results`, and explicitly cannot answer a
question. Ambiguity, insufficient evidence and incomplete scans remain distinct.

Managed-record project declarations override page projects, then configured
project folders, then inferred title/section/body mentions. Arrays support multiple
projects. Long names beat embedded shorter names; explicit unrelated membership
wins over many incidental references. Existing notes need no migration. Folder
mappings union if they overlap. Legacy single-mention inference remains imperfect.
Relations are explicitly expanded/labeled, never access control or a vault sandbox.

BM25 is retained because it demonstrates improvement with the existing architecture.
Benchmark-only FTS5 and the pinned Strata BM25 component rank more broadly but have
no production sufficiency/approval boundary. They are not full competing products.

## 3. Frozen retrieval evaluation

Original 21 questions/judgments are unchanged: before and after Recall@5/MRR@5
**1.000**, Precision@5 **.2353**, returned precision **.9706**, negatives **4/4**.
All Iteration 4.5 corpus, judgments, scripts and committed measurements are unchanged.
Its previously seen held-out data is now diagnostic, not unseen.

A separately authored fresh set was frozen before code changes: four unseen
projects, 13 notes, 36 questions, alternative evidence groups and new phrasing.
SHA256: `e33ce79d0ead28360a5337c87991f8607e73a4ce57e906e3a70cf55f5f3f78b7`.
It was not used to tune retrieval or revise judgments after results. The same
implementer authored it; this is **not independent external/blinded authorship**.
That part of the requested independent evaluation remains a limitation.

Same query/source scope and 6500-character evidence budget; ranking-only cap is
20 paths/100000 characters. Macro metrics exclude negatives from positive recall.
“All sources” means complete judged source-group coverage within budget, not full
answer correctness. Negative rejection means no strong path, not proven model
abstention. Rich Pamyat provenance consumes more budget than component excerpts.

| Set | Engine | Recall@5 | MRR | All sources | Negative rejection |
| --- | --- | ---: | ---: | ---: | ---: |
| diagnostic45 | before | 0.678 | 0.656 | 0.644 | 0.929 |
| diagnostic45 | after | 0.867 | 0.811 | 0.867 | 0.929 |
| diagnostic45 | sqlite-fts5 | 0.967 | 0.900 | 1.000 | 0.000 |
| diagnostic45 | strata-bm25-component | 1.000 | 0.919 | 1.000 | 0.000 |
| fresh46 | before | 0.742 | 0.758 | 0.710 | 0.800 |
| fresh46 | after | 0.823 | 0.839 | 0.774 | 0.800 |
| fresh46 | sqlite-fts5 | 1.000 | 0.922 | 1.000 | 0.000 |
| fresh46 | strata-bm25-component | 1.000 | 0.941 | 1.000 | 0.000 |

Diagnostic paraphrase Recall@5 rises **0 → 1.0**; fresh paraphrase **.50 → .75**.
Diagnostic accomplishment source recall rises **.333 → 1.0**, but its strict useful
literal evidence coverage remains **.333**. Fresh professional contribution source
recall remains **1.0**. Fresh multi-source source recall improves **.25 → .50**,
yet **neither** fresh multi-source query has all required source groups. Mirrored
passage collapse also misses a distinct-source group in the fresh dedup question.
Identifier/setup/temporal misses persist. One diagnostic ambiguity and one fresh
unsupported question still return a strong path (13/14 and 4/5 negative rejection).
Lexical sufficiency is a heuristic, never factual validation.

Explicit-scope membership errors fall from **42 to 0** on diagnostic traces and
remain zero on fresh traces. Exact source-line/prefix accuracy is **1.0** before
and after across evaluated returned passages; targeted tests cover defects absent
from those fixtures. Membership precision and denominators, every query/path/status,
and failures are in `evaluation/iteration46/retrieval-results.json`. The old literal
support-string metric remains unchanged; fresh group metrics do not measure entailment.

## 4. Professional contribution foundation

[Schema, examples and enumeration](CONTRIBUTIONS.md) describe the optional work_log
extension. Stable supplied id/eventId, task reference, actor/attribution, date or
range, status, individual contribution, outcomes/evidence/verification, learning,
feedback, goals and related updates are preserved without filling unknowns.
Append-only progress events distinguish a task from later discussions. Exact ids
and task references support deterministic comparison, not semantic automatic merging.
Concurrent sealed creates cannot install the same identity in separate notes.

The read-only `contributions` tool scans every allowed note, returns structured
source/revision/line entries, and paginates deterministically without top-k ranking.
Tests enumerate all 31 dated events across pages, exclude a hidden-scope event,
retain unknown dates, disclose legacy/malformed records, collapse exact mirrors,
retain conflicts even across date filters, and invalidate cursors after edits.
Completeness is limited to allowed structured scope. Event totals are not distinct
accomplishment counts. No final report or performance-review synthesis exists.

## 5. Observable Claude context overhead

Same inventory method as 4.5: full base/server instructions and six discovered
skill descriptions, selected skill/reference files, used tool definitions and
fresh serialized SDK responses; estimate `ceil(UTF-16 chars/4)`. Actual Claude
CLI/model tokenization, billing, reasoning, prompts/history, argument tokens,
cache/turn effects and instruction adherence were not measured.

| Scenario | Before estimate | After same inventory | After + operator templates |
| --- | ---: | ---: | ---: |
| coding-with-no-memory-call | 1430 | 544 | 746 |
| project-recall | 3301 | 1814 | 2016 |
| troubleshooting-recall | 3958 | 2284 | 2487 |
| new-fact-capture | 6303 | 3945 | 4147 |
| existing-note-update | 6957 | 4401 | 4603 |
| organized-meeting | 7976 | 5528 | 5730 |
| wrap-up-upper-loaded-workflows | 10107 | 7247 | 7449 |

Six skills and four shared references remain. Base/discovery shrinks 5720 → 2173
characters; configured definitions shrink 7817 → 5523 characters with nine tools
instead of ten. Disabled write/log/rename are no longer exposed as usable actions;
legacy unconfigured seven-tool behavior remains. Backend schemas/validation remain
strict even where tool guidance points to conditional schema documentation.

The new generated local-command templates add **810 characters (~203 tokens)** in
this fixture; path lengths change this. If the client eagerly loads all nine tool
definitions during idle coding, the measured base + all-schema + operator strings
are about **2127 estimated tokens**, not the 746 deferred/used-schema scenario.
Actual discovery rendering/deferral is unverified. Detailed capture references load
conditionally. Ordinary coding with no memory call still has fixed session overhead.
Targets are met for base guidance, nearly met for simple recall/routine capture,
and exceeded by conservative upper-loaded wrap-up. Do not remove safety checks to
meet a number. The wrap-up row loads all six skills; selective use can be smaller.
No claim is made that memory consumes zero Claude coding allowance.

## 6. Reviewed capture and friction

`capture-queue <ids...> --config <file>` opens one local interactive session,
displays exact source/target/full diff, and asks separately for each fingerprint:
approve, reject or skip. Receipt creation reuses sealed proposals, expiry, policy,
revision checking and local keys. Rejection persists for that proposal; skip grants
nothing. No note is applied by the queue. MCP apply remains per-note and revalidates
sources/target; stale changes fail independently. Recovery/locks/read-only remain.

| Notes | Old terminal commands | Queue commands | Individual confirmations | MCP calls |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 1 | 1 | 3 |
| 2 | 2 | 1 | 2 | 6 |
| 5 | 5 | 1 | 5 | 15 |

Executed fictional traces use search/capture/apply per note and two operator chat
requests (save, then apply), excluding setup/discovery/retries. The old CLI counts
follow its per-note mechanism. These are simulated trusted operator choices, not
real-user timings or autonomous production approval. Queue tests cover approve,
reject, skip, exact receipt binding, expiry, stale targets and piped-input refusal.
Broader candidate detection may make two proposals depend on the same compared
note. Applying one can invalidate the other: refresh/re-propose rather than bypass
revision checks. Demonstration wrap-up applies independent work before its compared
architecture change to avoid a known dependency.

## 7. Performance and resource tradeoffs

Windows Node 24.13.1; fresh sequential child for each engine/size; one cold query,
20 subsequent warm development queries. OS cache is not flushed. Shared-host load
and filesystem effects make timings noisy; no controlled statistical significance
claim. Cold includes first scan/preparation, not dependency installation.

| Engine | Notes | Cold ms | Warm median ms | Warm p95 ms | Retained heap MiB | Retained RSS MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| before | 100 | 156.1 | 39.7 | 44.3 | 12.8 | 76.0 |
| after | 100 | 177.8 | 38.3 | 43.4 | 13.0 | 77.2 |
| before | 1000 | 530.6 | 305.7 | 330.5 | 18.2 | 137.3 |
| after | 1000 | 841.3 | 341.3 | 365.1 | 18.9 | 138.6 |
| before | 5000 | 3383.3 | 1468.0 | 1736.4 | 41.1 | 278.7 |
| after | 5000 | 4009.4 | 1591.9 | 2351.3 | 43.1 | 238.1 |

At 5000 notes warm median rises about 8%, p95 about 35%; richer cached term counts
add roughly 2 MiB retained heap. RSS is process/GC/host dependent; a lower observed
RSS is not a guaranteed memory improvement. All raw trials, source/index bytes,
peak RSS and component timings are recorded. Filesystem revalidation still dominates
Pamyat; benchmark prepared FTS5/Strata indexes are sub-millisecond warm operations
and omit that ongoing work. This is not a full-product latency comparison. No new
idle service, watcher, telemetry, AI API, embeddings or production database was added.
Idle CPU, actual Claude latency and real client concurrency remain unmeasured.

## 8. Dependencies, licensing and security

Production dependencies/lockfile unchanged: MCP SDK, gray-matter and Zod, with the
existing Node/TypeScript toolchain. Full npm audit reports **zero vulnerabilities**.
Upstream Apache-2.0 LICENSE/attribution and NOTICE are retained/extended. New benchmark
sources/work records are fictional; competitor components and downloaded datasets
remain unvendored in ignored cache. Published numerical results contain no raw
third-party corpus, private paths, keys or real work data.

[Security documentation](SECURITY.md) covers the source/marker/profile fixes and
queue trust boundary. Notes remain untrusted. Same-user unrestricted agents can
bypass model instructions/TTY checks or read keys; independent terminal and client
permissions remain necessary. Secret detection is heuristic. Project filters are
relevance, not filesystem isolation. Local storage does not make Claude inference
local. This original development history remains unsanitized and must not be pushed;
the separate sanitized publication workflow and both remotes are preserved.

## 9. Verification and intentional compatibility changes

**110 production tests passed** (87 retained + 23 new), zero failures/skips.
**10 benchmark-harness tests passed** (six retained + four new). Original 21
regression and frozen 4.5 files/judgments are unchanged. Package dry-run excludes
benchmark cache, top-level evaluation harness, third-party downloads/environments,
private config, capture history and signing keys. Git whitespace checks pass.

Three existing test files intentionally change expectations: foundation/retrieval
SDK inventory now has nine configured tools; grouped workflow applies the independent
work proposal before a compared-note edit. The evaluation driver uses the same order.
No stale-source, approval or read-only check was weakened. The five review tests were
red before their fixes. Additional integration covers the actual MCP contributions
interface as well as backend enumeration/capture.

Run `npm test` (Windows junction permission required), and the two harness test files
as described in [reproduction instructions](../evaluation/iteration46/README.md).
No actual Claude session/account-history access, work-laptop changes, paid AI call,
transcript processing, Teams/Outlook integration, general automation or public push.

## 10. Remaining limits and Iteration 5 readiness

The structured identity/date/evidence foundation is ready for a separately scoped
Iteration 5 design. It is not ready to produce authoritative performance reviews:
legacy interpretation, uncertain attribution/evidence, semantic duplicates and
complete multi-source recall still need human review. There is no latest-status
rollup or automatic distinct-accomplishment count. Pagination is optimistic and
requires restart after edits; vault-wide reads are not atomic.

Fresh evaluation was pre-frozen but not externally independently authored; an
independent blinded review remains outstanding. Basic Memory full-product setup
was considered but offline dependency resolution could not supply its pinned
FastAPI dependency. No full Basic Memory/Strata competitor workflow was tested.
Real Claude /context and /usage, permission controls, model routing/injection
behavior and employer-approved deployment remain manual acceptance work.
Stop after this local Iteration 4.6 commit; preserve separate sanitized publication.
