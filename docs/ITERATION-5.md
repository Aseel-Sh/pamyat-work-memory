# Iteration 5: professional development and reporting

Implemented locally on codex/work-memory-foundation from
`a1df127caab5d98e4bcf8a62a1998619887babf0`. Final commit hash is supplied in the
completion message. No public push, work-laptop setup or Iteration 6 work.

## Professional architecture and schema

Reuse Markdown, contribution identities/events, existing vault folders, capture,
local review, revisions, locking/recovery and enumeration. No new production
service, model, index, database or dependency. The complete contribution collector
is shared between old enumeration and new read-only aggregation. Old records remain
valid. Optional workType separates declared delivery, investigation, learning,
documentation and collaboration; missing classifications remain unknown.

Goals add versioned pamyat-goal snapshots in category professional, with stable
id/eventId, title/description, explicit origin/agreement, known dates/category,
status, milestones/criteria, supporting contributions/learning/evidence/feedback,
progress and update/replacement references. Goal source/verification and capture
metadata reuse the existing provenance model. Suggested goals never become agreed
by default; agreed requires recorded confirmation and independent operator review.
No inferred deadlines, percentages or automated goal score. Changes append to exact
existing notes, preserving history; replacements bind the previous goal source and
require separately reviewed old/new updates. See [schema](PROFESSIONAL.md).

## Aggregation, counting and cutoff semantics

The professional MCP tool exposes report, goals, resolve and evidence actions.
Report inventories scan all allowed structured records, group stable identities
rather than prose/tickets/events, and return bounded pages with snapshot checks.
Source mirroring retains distinct citations without multiplying counts. Exact
references identify candidates; similar prose and shared tickets never merge tasks.
Goal links use known stable ids; old labels are disclosed, not silently mapped.

Explicit inclusive date ranges, Monday-start calendar weeks, months, quarters and
custom periods are supported. Anchor/current/joining dates come from known client
context; the backend never assumes host today. Period activity and status as of the
end are separate. Later completion cannot become earlier delivery. Ongoing/planned/
blocked/ambiguous work can carry forward with zero period events; prior completed
work without current activity is omitted from routine summaries.

Date ordering and same-day updateOf chains justify status only when consistent.
Unknown dates, contradictory ties, overlapping cutoff ranges, missing/backward
parents and conflicting identities yield ambiguity. Individual-only/actor filters
inspect full identity history, including other projects, to prevent attributing team
completion to personal work. Completed-status counts are not production-delivery
counts. Goal completion remains an explicitly reviewed declaration.

Compact rows disclose capped narratives/events and initial citations; evidence
pagination preserves every event/source span, including mirrors. Targeted read
expansion uses exact path/line/endLine/revision. Every cursor page is required;
counts are global identities, not per-page counts to add. Changed sources/registry/
filters invalidate continuation. Snapshots are optimistic, not vault-wide atomic
filesystem transactions.

## Workflows and examples

Nine skills retain all six original workflows and add goals, progress and
performance-review. One conditional shared reference handles professional semantics.
Natural prompts need no ids, JSON or exhaustive forms. Resolve existing work,
propose meaningful progress updates and keep unknowns absent. Reports remain drafts;
explicit saves use reviewed capture, including under automatic policy. No send or
scheduled/automatic reporting. Saved drafts use configurable category report and
ordinary sourced Markdown; no parallel report format/store.

Progress supports weekly/monthly/project/custom and manager/PA updates. Review
preparation supports supplied competency questions/templates, useful supported
technical themes and concise wording. Growth questions separate actual learning,
feedback/evidence gaps and optional suggestions. Manager inventories withhold
narratives, and drafts should omit unnecessary technical details/ids; private source
appendices preserve claim review. This is not automatic sensitivity classification.

The [fictional vault](../examples/professional-vault) contains multi-month onboarding,
progress, local verification, shared work, learning, feedback, revised/replaced and
unagreed goals, mirrors, conflicts, unknown dates and legacy notes. The
[manually authored examples](PROFESSIONAL-EXAMPLES.md) include weekly and monthly
summaries, PA preparation, goal progress and a sourced self-assessment. These
illustrate intended wording; no Claude-generated report quality was measured.

## Accuracy and completeness results

Deterministic expected inventories are committed in evaluation/iteration5/expected.json.
The frozen fictional source hash, executed SDK traces and measurements are adjacent.

| Check | Result |
| --- | --- |
| October contribution identities | 7/7 expected, with repeated events/mirrors deduplicated |
| October cutoff statuses | 7/7 expected; November completion remains October ongoing |
| Individual-only identities | 5/5 expected; shared/unknown attribution excluded with counts |
| Reliability-goal associations | 3/3 expected; legacy label remains unresolved |
| Mirrored retry evidence | All 4 event/source citations across 2 notes retained |
| September-November identities | 9 distinct tasks, including separate shared-ticket contributions |
| Large October inventory | All 77 identities traversed, no repeated ids, bounded pages |
| Missing evidence/legacy/unknown/conflict | Disclosed; no authoritative-coverage assertion |

Tests cover known date ranges, status chronology, goals/origins, source spans,
reviewed legacy conversion, independent approvals, concurrent goal identities,
stale replacement sources/cursors, oversize/incomplete scans, exclusions, manager
narrative withholding, read-only MCP calls, prompt-injection data and reserved record
fences. Technical code examples inside outer Markdown fences cannot become goals.
These are small deterministic inventory tests, not population-level accuracy,
authenticated work evidence, live model adherence or semantic duplicate detection.

## Context and manual effort

Same observable string inventory as Iteration 4.6: UTF-16 chars/4 estimates include
base/server guidance, discovered skill descriptions, selected full skill/reference
files, used JSON tool definitions and serialized SDK responses. Operator templates
are included in the table. Arguments are counted separately. Prompts/history,
reasoning, synthesis, caching, tokenization and billing are unmeasured.

| Scenario | MCP calls | Inventory page calls | Response characters | Estimated tokens including operator templates |
| --- | ---: | ---: | ---: | ---: |
| activated-coding | 0 | 0 | 0 | 867 |
| project-recall | 1 | 0 | 1665 | 2137 |
| routine-work-log | 3 | 0 | 6306 | 4558 |
| goal-update | 4 | 1 | 9199 | 6405 |
| weekly-report | 2 | 2 | 10130 | 4962 |
| monthly-report | 3 | 3 | 14993 | 6178 |
| performance-review | 5 | 4 | 21969 | 8190 |
| large-monthly-report | 11 | 11 | 77736 | 21864 |

Persistent work prompt grows **728 → 827 characters**; base/server/discovery plus
operator guidance grows **746 → 867 estimated tokens**. If all tool definitions are
eagerly loaded, the idle estimate is **2127 → 2401**. Actual client deferral is
unverified. Simple recall response size remains 1665 characters; its estimate grows
from 2016 to 2137 because of discovery/routing. New reporting references and responses
load only on relevant requests, not ordinary coding. Actual Claude billing remains
unknown; no claim of zero coding allowance usage.

Routine work-log uses three MCP calls and one separately simulated local confirmation;
goal update uses four calls and one confirmation. The existing local queue still
supports several individually reviewed proposals. Report/goal/evidence pagination
is counted in full, with no silent first-page report. Broad 77-task histories remain
expensive; use explicit project/goal/period scope when useful and expand only needed
sources. The compact inventory reduced duplicate narrative/citation costs, while
preserving bounded details and complete source expansion. No source validation or
approval was removed to meet a token number.

Raw elapsed times are one shared-host scripted SDK run, excluding server/fixture
startup and human review time; they are not latency SLAs or full resource benchmarks.
No broad retrieval/competitor optimization was reopened. The original 21-question
regression remains Recall@5/MRR 1.0, Precision@5 .2353, returned precision .9706 and
negative rejection 4/4. Original 4.5/4.6 benchmarks/judgments/artifacts are unchanged.

## Verification, security and compatibility

**132 production tests passed**: all 110 retained plus 22 new. **13 benchmark-harness
tests passed**: all ten retained plus three new. Zero failures/skips. Full npm audit
reports zero vulnerabilities. Dependency lockfile unchanged. Package dry-run excludes
private config, signing keys/history, ignored caches, downloaded corpora/environments
and top-level benchmark harness; fictional professional examples are included.

Intentional existing-test updates: configured inventory grows 9 → 10 tools; plugin
version becomes 0.5.0, skills 6 → 9 and natural-language acceptance examples 13 → 16.
Legacy unconfigured seven-tool behavior and technical workflow/safety regressions
remain. Contribution enumeration gains endLine and mirror sources without changing
its deduplicated event count. Old workType-less logs and existing layouts need no
migration. The newly shared record reader preserves exact spans and ignores nested
technical demonstrations.

Goals/reports cannot bypass exact source/target revisions, read-only policy, sealed
local confirmation or recovery protections. Nested text fields cannot inject raw
professional record fences. All notes are untrusted; prompt-injection tests establish
backend data/write boundaries, not real model immunity. Same-user unrestricted agent
file/terminal access and heuristic secret detection remain limitations. Project
filters are relevance, not filesystem isolation. Manager withholding is data
minimization, not a guarantee against disclosing every sensitive fact. No raw work,
employer-specific criteria, real feedback, telemetry, external AI API or new runtime
network service was introduced. Apache-2.0 license, NOTICE and upstream attribution
are retained. Original unsanitized history/remotes remain local; preserve separate
sanitized publication.

## Deployment readiness and remaining limits

Ready for final deployment verification on an approved device and Claude client,
not represented as already deployed. Build/test and update the owned private profile
using [setup](SETUP.md); expect ten configured tools and nine skills in a fresh work
session. Use [the reproduction commands](../evaluation/iteration5/README.md) for
fixtures and all benchmark regressions.

Claude CLI remains unavailable on PATH. Natural routing, real report wording,
sensitivity judgment, template adherence, actual billing and model prompt-injection
resistance require live acceptance. Manually authored examples are not a model
quality benchmark. No work-laptop/user account-history changes were made.

Status/association are conservative submitted-data interpretations. Snapshot updates
must preserve known fields; no automatic semantic merge, proficiency rating,
performance rating, outcome verification or goal completion inference is provided.
Legacy-goal identification is heuristic; unknown/malformed/excluded work can prevent
complete reporting. Compact results require targeted expansion for omitted qualifiers.
Large inventories scale in context and filesystem work. Manual source edits can
invalidate pagination; restart rather than mix pages. Manager drafts need user review
before any sharing. Stop after this local Iteration 5 commit; do not push unsanitized
history or begin Iteration 6.
