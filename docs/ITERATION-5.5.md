# Iteration 5.5: lossless context efficiency

Based on local Iteration 5 commit 9ad213bb0891112a0786ddcf647b39380ccc93e9.
No feature expansion, dependencies, production database/service or public push.

## Decisions

- MCP capture returns sealed ids/fingerprint, target/revision, expiry, project/evidence/
  state, review reasons and candidate/conflict information without repeating diff,
  submitted source or capture timestamp. All identifiers remain full length. Detailed
  MCP review remains available, and independent local review still prints the full
  source/diff before exact approval. Error/applied/partial outcomes are untouched.
- Professional format compact is opt-in. Full format remains compatible. Page-local
  itemDefaults factor repeated exact JSON values; explicit item fields override them.
  Only keys present in every item can have defaults. No narrative, outcome, status,
  attribution, source value or uncertainty is summarized or removed by this encoding.
- Continuations reference first-page metadata via the full snapshot hash. Retain
  the first page's range/counts/completeness/coverage. A client missing that metadata
  must restart; the supplied decoder refuses a wrong/missing snapshot. Every page
  still includes snapshot, nextCursor and pageComplete. Changes still invalidate
  cursors. Encoding is applied before fitting the same configured context cap, so
  more records fit per call without lowering evidence limits.
- Existing inventory detail caps remain explicit, unchanged from Iteration 5. Exact
  equivalence is to that full inventory, not a claim that its summaries contain every
  byte of Markdown. The same complete evidence pagination and targeted read expansion
  remain necessary for omitted details/qualifiers. All qualifying identities survive.
- Goal mutation fields move to conditional goals.md; contribution mutation fields to
  contribution.md. Routine reports do not load goal-write schemas. Ordinary technical
  captures do not load contribution schemas. Shared safety and source rules remain.
- Private profile command templates move from session.md to owned operator.md. The
  operator opens that local guide when reviewing; review.md explains the location.
  This adds a file-opening step (bookmark it), without an extra MCP/model call. The
  model need not read shell templates to establish authorization. Never execute them
  through Claude, emulate confirmation or read keys. Update the existing owned
  profile to regenerate it; older profiles retain old overhead until updated.
- Persistent guidance explicitly requires actual repository inspection for current
  code/behavior. Memory supplements that work. Reuse adequate session evidence and
  cached references, while always refreshing source/target revisions before mutation.

## Complete observable workflow inventory

Numbers estimate ceil(UTF-16 characters / 4), not actual model tokens/subscription
usage. Both sides include base/server guidance, discovered skill descriptions,
selected full skills/references, used tool schemas, canonical JSON-RPC tool requests
with all arguments, every serialized response/page and the same targeted evidence
expansion calls. Request ids normalize to 0 (transport-generated id digits are not
measured). The baseline operator template uses the original 810-character fixture;
new ordinary sessions load none. Local independent operator review is outside model
context. Prompts/history, reasoning/synthesis, cache effects, client formatting,
discovery handshake envelopes and actual tokenizer/billing remain unmeasured.

Before runs compiled Iteration 5 source; after runs the new implementation. Both use
identical fictional fixtures, dates, budgets, judgments and scripted SDK choices.
The multi-month case includes targeted evidence enumeration plus verification read.
Routine flows do not request a redundant model diff because the local human reviews
it. The model-inspection variant requires a diff in model context: before uses its capture echo; after additionally calls review. It measures the extra request/response instead of claiming free inspection.

| Workflow | Before estimate | After estimate | Reduction | MCP calls |
| --- | ---: | ---: | ---: | --- |
| activated-coding | 867 | 706 | 18.6% | 0 → 0 |
| project-recall | 2190 | 2029 | 7.4% | 1 → 1 |
| routine-work-log | 4842 | 4265 | 11.9% | 3 → 3 |
| routine-work-log-model-inspection | 4842 | 5577 | -15.2% | 3 → 4 |
| goal-update | 6815 | 6138 | 9.9% | 4 → 4 |
| weekly-report | 5055 | 4423 | 12.5% | 2 → 2 |
| monthly-report | 6379 | 5094 | 20.1% | 3 → 2 |
| performance-review | 8511 | 7391 | 13.2% | 5 → 5 |
| large-monthly-report | 22997 | 13182 | 42.7% | 11 → 8 |
| larger-monthly-report | 84555 | 44505 | 47.4% | 44 → 31 |
| previous-troubleshooting-recall | 2735 | 2574 | 5.9% | 2 → 2 |
| new-project-fact | 4581 | 4081 | 10.9% | 3 → 3 |
| existing-note-update | 5107 | 4671 | 8.5% | 4 → 4 |
| organized-meeting | 6420 | 5842 | 9.0% | 6 → 6 |
| session-wrap-up | 7841 | 7269 | 7.3% | 7 → 7 |

The 77- and 307-contribution cases retain all identities and use fewer calls. Small
workflows improve less than the 25–40% target; no evidence/security trade was made
to force it. Recall is deliberately unchanged: no excerpt shortening, ranking change,
revision shortening or evidence removal. Activated-session savings are modest because
shared safety/discovery remains, and repository-inspection guidance was added.
If a client eagerly loads all schemas, fixed idle overhead is higher than this
used/deferred-schema estimate. Real client loading behavior needs live measurement.

## Quality and verification

135 production tests pass: all 132 retained plus three equivalence/safety tests.
14 benchmark tests pass: all 13 retained plus one measurement-arithmetic/scaling test.
One retained profile test intentionally checks templates in operator.md rather than
session.md; the rest of its installation/drift/removal checks are preserved.

Equivalence tests reconstruct complete paginated full records, counts, dates,
manager withholding, goal declarations, provenance and completeness for report,
goals, resolve and evidence actions. They cover false/empty/null overrides, full
cryptographic identifiers, missing metadata refusal, operator/MCP detailed preview,
no model approval and stale targets after authorization. Existing source/conflict,
read-only, parser, crash recovery and goal/counting tests remain intact.

Original 21-question retrieval regression remains Recall@5/MRR 1.0, negatives 4/4,
Precision@5 .2353 and returned precision .9706. Frozen Iteration 4.5/4.6/5 judgments
and results remain unchanged. Dependency audit: zero vulnerabilities. Package dry-run
excludes caches, benchmark downloads/checkouts, private configuration, history/keys
and top-level evaluation scripts. Upstream licenses/NOTICE remain. All new test data
is fictional; no actual work or employer criteria used.

## Tradeoffs and live acceptance

When the model needs its own complete diff, the measured work-log workflow grows
4842 → 5577 estimated tokens (about 15%) and 3 → 4 calls. Pay that cost when
needed; do not skip semantic inspection for a smaller number. Capture clients that
previously parsed diff/source/capturedAt directly must now request review; direct
CaptureEngine/local full review remains unchanged.

Explicit defaults/metadata indirection require the model to retain first-page context.
A context reset must restart; clients can keep requesting full format if preferred.
Live Claude usability of defaults is unverified. No opaque string/token dictionary,
short cryptographic identifier or lossy AI summary was introduced. Additional detailed
review/evidence reads must be budgeted when needed; the measured savings do not prove
all future workflows will use fewer tokens. Large reports still consume substantial
context and depend on deliberate scope and evidence expansion.

Claude CLI/model did not run. Test normal coding versus recall, goals/report pagination,
metadata retention after context compaction, full detail requests, human operator.md
review, actual repository investigation, manager wording and /context /usage. Verify
source citations/outcome qualifiers on identical before/after tasks and actual billing.
Use approved device/client permissions; same-user unrestricted agents remain outside
backend approval guarantees. No changes to the separate sanitized publication checkout
or public remote. Stop at this local iteration; no Iteration 6.
