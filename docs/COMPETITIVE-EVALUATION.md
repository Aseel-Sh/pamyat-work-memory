# Iteration 4.5: product and competitive evaluation

Evaluation date: 2026-12-05. Production baseline: `11d200a` on
`codex/work-memory-foundation`. Production code, dependencies, storage, retrieval,
capture policies and Claude integration are unchanged. Benchmark infrastructure
and fictional fixtures are outside `src`, under `evaluation/iteration45`; downloads
and third-party source/compiled components are ignored under `.benchmark-cache`.

## Decision and the coding-token question

Pamyat has useful note-preservation and reviewed-write foundations, but the small
original benchmark overstated the breadth of its retrieval readiness. The expanded
tests expose paraphrase/coverage gaps, multi-source omissions, loose native project
membership, and substantial capture instruction/review overhead. Do not call it
competitive with every memory product or ready to produce authoritative monthly
reviews. Preserve it for a controlled fictional/read-only pilot while addressing
the must-fix items below. No architecture change is implemented or automatically
approved by this evaluation.

It does **not** search the vault on every coding turn, run an extra model, ingest
sessions in the background or consume tokens while an idle Pamyat server waits.
The no-search behavior is workflow guidance, not a live-model guarantee; the
server itself does not initiate client/model requests.
But “no search” does not mean “no context overhead”: persistent guidance/server
instructions/skill discovery still add measurable strings in an activated work
session. Captured memory and loaded skills can remain in the conversation and be
processed on later requests. The earlier 417–2229 estimates counted **responses
only**, not total Claude usage.

| Scenario | Measurable characters | Chars/4 estimate |
| --- | ---: | ---: |
| Activated work session, no memory call | 5,720 | 1,430 |
| Simple recall example, including loaded instructions/schema/response | 13,202 | 3,301 |
| Troubleshooting recall example | 15,831 | 3,958 |
| New fact capture example | 25,210 | 6,303 |
| Existing-note update example | 27,826 | 6,957 |
| Organized meeting example | 31,903 | 7,976 |
| Wrap-up with all workflows loaded (upper loaded-workflow example) | 40,425 | 10,107 |

These are inventories, **not actual model tokens, billed input, quota percentages,
or complete session totals**. They include base guidance, full server instructions,
six skill description strings, selected skill/reference files, serialized used
tool definitions and the previously measured example responses. They exclude
normal coding context, client rendering, tool-name listing, local operator-path
template, reasoning/synthesis, tool requests and repeated-turn/cache effects.
Reference loading is modeled explicitly, not observed in a live Claude client.
The raw inventory also includes all-schema and per-tool sizes, for eager clients.

The existing six SDK workflow traces use 1/2/3/4/6/7 MCP calls for project recall,
troubleshooting recall, new fact, note update, meeting and two-note wrap-up.
Their response-only sizes are 1665/2842/2805/4163/8240/8916 characters, estimated
417/711/702/1041/2060/2229 tokens. These are components of the inventory above,
not additional totals to add twice. Source/policy validation and local operator
review were not removed to improve these figures.

Current [Claude documentation](https://code.claude.com/docs/en/costs) says MCP
definitions are deferred by default; `/context` shows context use and `/usage`
shows actual account usage. Client versions/settings differ. Do not add the full
schema inventory to every turn as if eager loading were guaranteed, or assume
prompt caching makes context free. Claude Code was unavailable locally, so actual
client accounting remains a deployment check.

For coding capacity: use memory only for useful project/prior-work context, reuse
retrieved context, make focused queries and request one selective wrap-up rather
than repeated capture after small edits. These behaviors are already guided;
actual adherence needs client testing. Compressing shared capture instructions is
valuable future work. Do not remove evidence/approval checks to reduce tokens.

## What was independently executed

| System/layer | Exact version | Executed here | Limits/blocker |
| --- | --- | --- | --- |
| Customized Pamyat | `11d200a` | Real retrieval, official MCP SDK workflows, 87 production tests, context inventory | No Claude model/client; no answer synthesis evaluation |
| Original Pamyat | `21b5b43bf6a5b72d3d1cc159086094dde257177b` | Exact searchPages source, transpiled with existing TypeScript | Shared parsed pages; no original MCP/filesystem timing or dependency install |
| SQLite FTS5/BM25 | Node 24.13.1 bundled SQLite; exact SQLite version in results-context.json | Real local FTS5, Porter tokenizer, safe bound OR query, persisted benchmark-only index | Conventional baseline, not a complete memory product; no abstention policy |
| Strata 2.3.0 | `55e60bbf1c67821dd4f867d92d38abaec589fe9d` | Exact BM25Index, tokenizer, stemmer and config modules | **Component only**, not full SQLite/hybrid/graph/reasoning product or hooks |
| Basic Memory | `3a7b15366e66a7ded73f0705b28b17293a3ae65a` | Four pure query-compiler cases from pinned source via AST | No full app, ingestion, FTS repository, relaxed retry, safety or resource benchmark |
| Claude-Mem 17.2.4 | `b1887292f0eb8026d74f7c23f32c1ca879291e70` | Source/manifests/docs reviewed | No Bun worker/hooks or model-backed compression installed |
| Mem0 2.2.1 | `cae3d8cda89437863e047a311688d7f44cceef60` | Source/manifests/docs reviewed | No LLM/embedding/vector infrastructure or API calls |
| MemPalace 3.12.0 | `b55134ee619b8b6bc8330183f88cc99112745a89` | Source/manifests/docs reviewed | No Chroma/model downloads/mining/background integrations |
| Claude Code native memory | Official docs inspected 2026-12-05; client unavailable | Documentation only | No installed client/version; no private session access or model test |

Every named repository exists and has usable documentation. Exact repository,
license, source component hashes and dataset pins are in
`evaluation/iteration45/versions.json`. Partial-clone checkout failed with missing
objects; full shallow source clones for Basic Memory/Strata resolved that issue.
No third-party installation script, automatic history parser or setup command ran.

### Installation and architectural review

- [Basic Memory](https://github.com/basicmachines-co/basic-memory/tree/3a7b15366e66a7ded73f0705b28b17293a3ae65a)
  is the closest documented Markdown/Obsidian alternative: note edits, observations,
  wikilinks, projects and optional semantic search. Its current AGPL-3.0-or-later
  Python manifest includes SQLAlchemy/SQLite, FastMCP, web/database stacks,
  fastembed/sqlite-vec, OpenAI and optional telemetry dependencies. Telemetry is
  explicitly disabled by default in inspected config. A full isolated install
  was deferred as disproportionate to this iteration's no-model test: it is a
  substantial dependency/environment exercise, not evidence of incompatibility
  or an inherent requirement for paid APIs. Its full behavior remains an important
  untested comparison. No claim that the four compiler cases establish product
  retrieval quality. Do not redistribute its source as Apache Pamyat code.
- [Strata](https://github.com/kytheros/strata/tree/55e60bbf1c67821dd4f867d92d38abaec589fe9d)
  uses SQLite/FTS5 with optional vector/model/graph channels. Its docs describe
  session-history indexing and lifecycle hooks; no-key local operation is documented.
  The manifest includes native better-sqlite3, cloud/PDF libraries and optional
  transformers; prepare runs Husky. Full native installation, history indexing and
  init were deliberately avoided. Its Apache-2.0 pure BM25/tokenizer component was
  practical to execute without those effects. Component performance does not
  establish full Strata performance or quality.
- [Claude-Mem](https://github.com/thedotmack/claude-mem/tree/b1887292f0eb8026d74f7c23f32c1ca879291e70)
  is Apache-2.0 at this pin, with a Bun runtime/worker and session capture plus
  AI compression in its documented product. Progressive retrieval is a useful
  idea, but installing automatic capture/worker/model workflows was outside this
  controlled manual-capture comparison. No developer-reported scores are reused
  as independently tested results.
- [Mem0](https://github.com/mem0ai/mem0/tree/cae3d8cda89437863e047a311688d7f44cceef60)
  is Apache-2.0 and oriented toward application memory APIs. Its inspected docs
  describe OpenAI defaults for inference/embeddings and configurable providers.
  Local alternatives are possible; they were not installed. A vector/application
  memory layer does not by itself satisfy inspectable evolving Obsidian documentation
  and individually evidenced accomplishments.
- [MemPalace](https://github.com/MemPalace/mempalace/tree/b55134ee619b8b6bc8330183f88cc99112745a89)
  is MIT and documents no-key operation. Its manifest includes Chroma, tokenizers,
  NumPy and model-download paths, plus optional storage backends. Hierarchical
  organization, source/date provenance and retrieval budgets are useful ideas.
  Its model-backed/mining setup and full benchmarks were not executed here.
- [Native Claude memory](https://code.claude.com/docs/en/memory) is the smallest
  operational alternative when ordinary client-managed notes are enough. The docs
  distinguish explicit instructions from auto memory. Native memory alone has not
  been shown here to provide an existing-vault MCP interface, exact sealed review,
  revision-bound edits or durable accomplishment identity/evidence. No personal
  Claude memory was read to make this assessment.

License names above describe inspected files, not a legal opinion about a proposed
deployment. Dependencies were reviewed for execution requirements; no full
transitive security audit of uninstalled competitors is claimed. Network calls in
this evaluation were limited to public source/dataset acquisition, documentation
and npm advisory checks, never model inference or work-data transmission.

## Dataset, fairness and metrics

The fictional engineering benchmark has 54 Markdown notes, six distinct/similarly
named projects, 194 questions, 40 development and 154 held-out questions. There
are 180 positive and 14 negative/ambiguous questions overall; held-out has 146
positives and eight negatives. Its hash, judgments and split were frozen before
any competitive run. No ranking/production parameters or judgments were tuned
after observing held-out results. Correlated project/template families mean this
is a broader diagnostic, not a statistically independent sample of all engineering
work. Future unseen-project/human-authored tests are necessary.

Coverage includes identifiers, aliases, dependencies, setup, incidents, paraphrases,
multi-source/temporal decisions, plans versus implementation, conflicts, unsupported
claims, ambiguous references, long mixed notes, learning, attribution, blockers,
goals and duplicated accomplishment mentions. Professional records explicitly
separate individual tests, team rollout, learning and unknown production impact.
Goal notes are fixtures, not an implemented reporting feature.

All adapters receive identical source text. Native runs pass equivalent requested
project ids: Pamyat admits native name/id/body mentions, while other components use
fixture project metadata. These are **not equivalent isolation semantics**. The
additional raw-text control disables the Pamyat registry and removes supplied
project filters for everyone. It exposes ranking without attributing native
project inference gains to a pure ranker. This control was added after inspecting
native scope behavior, without changing the frozen corpus or model parameters.
A harness-only source-parity correction removed irrelevant quality-run fillers
that had initially existed only in Pamyat's filesystem; final quality artifacts
were regenerated with exactly the same sources. Scale fillers remain shared by
all adapters only in resource trials.

Document rank is measured to 20; Pamyat uses benchmark-only maxResults 20 and a
100000-character ranking response cap. Budgeted useful evidence is a separate
6500-character pass. Pamyat includes richer native metadata and up to two passages;
upstream keeps its native 160-character snippet; FTS5/Strata rankers use a neutral
query-overlap paragraph window, up to 900 characters per source. All source choice
and window selection are independent of gold labels. Metadata/excerpt tradeoffs
are deliberate, disclosed differences, not a common answer-synthesis pipeline.

Recall@k is macro source recall over positives; Precision@5 has fixed denominator
five; MRR and binary nDCG use top-20 unique sources. Negative rejection is separate.
Evidence coverage requires predefined literal supporting strings within returned
text at the judged path. Relevant-path precision is not semantic truth or actor
attribution accuracy. Retrieval recall is **not answer correctness**.

Some frozen source judgments are non-exhaustive: for example, a setup test command
also appears in an incident/work log, but its setup question judges Setup.md.
Thus a missed judged path is not always missing answer evidence. These labels were
not retrospectively changed to improve any score. Interpret failures using the
actual returned text; a future independently reviewed benchmark should include
all valid alternative evidence sets before freezing.

## Engineering retrieval results

Native requested-project track, held-out positives; negative column is eight
held-out unsupported/ambiguous questions:

| Adapter | R@1 | R@5 | R@10 | R@20 | P@5 | MRR | nDCG@20 | Evidence coverage | Negative rejection |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pamyat native | .558 | .675 | .675 | .675 | .151 | .658 | .642 | .675 | 1.000 |
| Upstream ranker | .466 | .914 | 1.000 | 1.000 | .210 | .675 | .760 | .380 | .000 |
| SQLite FTS5 | .760 | .966 | 1.000 | 1.000 | .223 | .900 | .925 | .678 | .000 |
| Strata BM25 component | .781 | 1.000 | 1.000 | 1.000 | .230 | .913 | .935 | .678 | .000 |

Raw-text control, held-out, same complete source information, no registry/supplied
project filtering:

| Adapter | R@1 | R@5 | R@10 | R@20 | P@5 | MRR | nDCG@20 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pamyat, registry disabled | .500 | .623 | .675 | .682 | .140 | .596 | .604 |
| Upstream ranker | .466 | .572 | .729 | .849 | .121 | .555 | .615 |
| SQLite FTS5 | .760 | .877 | 1.000 | 1.000 | .195 | .888 | .895 |
| Strata BM25 component | .781 | .911 | 1.000 | 1.000 | .201 | .901 | .905 |

These results do not justify calling customized Pamyat's ranker generally better
than conventional indexed lexical retrieval. Pamyat's stronger abstention trades
away recall. Indexed rankers return more marginal matches and have no tested
missing-evidence decision layer. Their high R@20 includes results a real client
would have to inspect and synthesize; it is not perfect knowledge or safe answering.

Professional held-out subset (47 positives, including individual attribution,
learning, blockers, goal progress and double-counting evidence):

| Adapter | R@5 | MRR | Budget evidence coverage | Complete multi-source coverage |
| --- | ---: | ---: | ---: | ---: |
| Pamyat native | .649 | .713 | .649 | .532 |
| Upstream ranker | 1.000 | .704 | .053 | 1.000 |
| SQLite FTS5 | 1.000 | .931 | .723 | 1.000 |
| Strata BM25 component | 1.000 | .936 | .723 | 1.000 |

Complete coverage here means all required paths, not all supporting text or a
correct generated accomplishment count. The low upstream evidence coverage shows
why finding the right document with a tiny generic snippet is insufficient.
Pamyat misses necessary professional sources often enough that authoritative
monthly/goal reporting should not yet rely on a single natural-language search.

### Representative failures and strengths

- `aurora-04`: “How does Aurora Lantern Renewal deliver authenticated traffic?”
  returns no Pamyat evidence despite documented HTTPS/mTLS communication. Across
  the 12 paraphrase-family questions, native Pamyat's judged R@5 is zero.
- `aurora-12`: asking what fixed SIG409 and what evidence supports it returns no
  Pamyat evidence, although Incident.md contains both cache eviction and verification.
- `aurora-06`: “What runtime is required to develop ALN?” misses the judged setup
  source. Vocabulary such as runtime/develop versus Node/uses causes lexical gaps.
- `aurora-07`: a command question returns a work log and other notes but misses the
  judged setup note. Some returned sources nevertheless contain the command:
  this demonstrates the incomplete-judgment limitation as well as note targeting.
- Native source traces contain 42 out-of-metadata-scope hits across all queries,
  including Aurora Loom notes under an Aurora Lantern request. Native mention
  matching is useful for relationships but is not strict project isolation. Use
  vault/exclusion/session controls for security; do not treat a project filter as
  an access-control boundary.
- Pamyat preserves explicit supersession/conflict provenance, bounded source
  passages and honest missing-evidence status; arbitrary text rankers do not
  acquire those guarantees merely by ranking relevant words.
- Raw indexed lexical rankers retrieve judged sources more reliably here; they
  also retrieve irrelevant evidence on every negative question. An abstaining
  answerer is not implemented/tested for them.

All traces, category metrics and development results are retained, including
failures; no best-query selection or expected-answer edits are hidden.

## Public benchmark: LongMemEval-S

Primary external source: [LongMemEval](https://github.com/xiaowu0162/LongMemEval/tree/9e0b455f4ef0e2ab8f2e582289761153549043fc),
MIT dataset revision `98d7416c24c778c2fee6e6f3006e7a073259d48f` from its official
Hugging Face distribution. SHA256 and selection ids are recorded in versions and
results. The full downloaded S file remains ignored, not committed or packaged.

The deterministic subset selects the first two lexicographic non-abstention ids
per six question types plus the first two `_abs` ids: 12 positives/two abstentions.
For each question, every original haystack session/turn is transformed identically
into one Markdown note per session, preserving role and supplied session date.
No oracle-only corpus, answer extraction, semantic preprocessing, model calls or
restricted-to-answer source transformation is used. Original questions and
answer_session_ids remain the source labels. Public results are separate from
engineering results.

| Adapter | R@1 | R@5 | R@10 | R@20 | MRR | nDCG@20 | Budget source coverage | Negative rejection |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pamyat | .417 | .542 | .542 | .542 | .583 | .551 | .542 | .500 |
| Upstream ranker | .208 | .750 | .861 | .972 | .531 | .619 | .972 | .000 |
| SQLite FTS5 | .569 | .917 | .917 | 1.000 | .856 | .880 | .917 | .000 |
| Strata BM25 component | .569 | .917 | .917 | 1.000 | .860 | .884 | .917 | .000 |

There is no new public passage-level gold, so the raw evidenceCoverage field
duplicates budget source recall and is not independent passage accuracy. This
small stratified subset is not an official LongMemEval QA score, leaderboard
result or a full-dataset result. Answer correctness, temporal reasoning, knowledge
updates and multi-session synthesis remain untested without an answerer.

[LoCoMo](https://github.com/snap-research/LoCoMo/tree/3eb6f2c585f5e1699204e3c3bdf7adc5c28cb376)
was verified and inspected. Its multimodal/conversation and QA design is relevant,
but executing a second transformed conversational subset would add limited value
before fixing current retrieval and judgment limitations. Its CC-BY-NC-4.0 license
is recorded; no LoCoMo data/results or model runs are claimed.

## Resource and operational measurements

Sequential fresh child per adapter/size, same source corpus and 21 development
queries. One first-engine query, then 20 warm trials; nearest-rank p95. Fixture
creation warms filesystem caches. OS cache is not flushed. Node 24.13.1/Windows;
raw trials include construction time, source/index disk bytes and process memory.

| Operation | Notes | First query ms | Warm median ms | Warm p95 ms | Construction/index ms | Peak RSS MiB | Retained heap MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Pamyat filesystem retrieval | 100 | 123.3 | 36.2 | 43.8 | 10.0 | 80.4 | 12.4 |
| Pamyat filesystem retrieval | 1000 | 493.0 | 325.2 | 346.5 | .9 | 140.4 | 17.8 |
| Pamyat filesystem retrieval | 5000 | 2962.3 | 1441.2 | 1603.7 | 1.0 | 250.6 | 39.6 |
| Upstream in-memory ranker | 5000 | 184.9 | 60.3 | 165.6 | 78.1 | 113.6 | 17.8 |
| SQLite FTS5 prepared index | 5000 | 2.2 | .6 | 1.4 | 206.1 | 103.1 | 17.8 |
| Strata BM25 prepared component | 5000 | .4 | .04 | .08 | 720.8 | 145.7 | 30.6 |

Full 100/1000/5000 tables are in results-resources.json. These are deliberately
different operation layers: Pamyat does filesystem discovery/revalidation and
rich passage generation; other components query already prepared data. They do
not prove full Strata/upstream/Basic Memory service latency or production startup.
Peak includes fixture generation/shared modules; retained heap is after GC,
not an exact index allocation. Same host conditions do not erase these differences.
No timings should be compared directly to older unrestricted-host Iteration 2 runs.

Pamyat writes no retrieval index; the 5000-note benchmark FTS5 database is
6,029,312 bytes, created in a disposable directory only. Strata's component uses
an in-memory index here; its full database disk size was not measured. No added
idle process, watcher, polling timer or model service was introduced. Idle CPU of
a long-running real client/full competitors was not sampled: it is unmeasured,
not reported as a fabricated zero. There were no paid API or additional software
charges in these runs; future subscription consumption cannot be inferred from
characters or a free local index.

## Product workflows, safety and everyday friction

| Scenario | Pamyat evidence | Alternative assessment, not an executed product comparison |
| --- | --- | --- |
| A: progressive project understanding | Actual SDK recall and incremental update tests; human-readable stable notes; retrieval gaps above | Basic Memory is the closest documented notes/graph workflow. Native memory is simpler for lightweight context. Strata focuses on history/search. |
| B: failed attempts to verified solution | SDK test retains unresolved hypothesis and appends scoped verification; tests prevent evidence promotion | Alternative provenance/extraction features need full product tests; their search scores do not prove failed/successful distinction. |
| C: meeting changes architecture | SDK planned decision appends to stable note; original meeting, metadata/history and source link retained | Basic Memory supports note edits; equivalent sealed approval/history preservation was not tested. |
| D: several weeks of accomplishments | work_log stores dates, individual/team distinctions, evidence/learning/blockers; repeated identical requests deduplicate | Every system still needs deliberate contribution identity and evidence conventions. No system was shown to generate a correct performance review here. |
| E: requested wrap-up | Six real SDK trace examples; two-note wrap-up uses seven MCP calls, separate proposals/approvals | Automated capture products may reduce manual steps but introduce monitoring/model workflows this user excludes. |
| F: available historical conversation | SDK historical source/AI evidence and duplicate tests; no account/history scraping | Basic Memory manual note creation fits conceptually; Strata/Claude-Mem/MemPalace history ingestion is documented but was not run on any actual history. |

The workflow driver supplies choices/arguments and simulates trusted local
confirmation, not model behavior. It does not demonstrate reliable Claude natural
routing, semantic deduplication or answer synthesis. Existing 87 tests execute
Pamyat's source/evidence, formatting, stale revisions, actual concurrent MCP
processes, interruption/recovery, secret rejection, read-only and approval
boundaries. Those are product-specific tested strengths, not proof every competitor
lacks comparable safeguards.

| Requirement area | Pamyat independently tested | Competitor conclusion |
| --- | --- | --- |
| Markdown/Obsidian/existing folders | Yes, existing paths and surgical formatting preservation | Basic Memory documents the closest equivalent; native memory uses client-managed Markdown; other stores are not interchangeable Obsidian vaults by default. |
| Provenance/evidence/history/plans | Explicit submitted status/source/revisions and retained changes | Docs advertise varying provenance/graph capabilities; equivalence unverified. |
| Exact review/stale/concurrent/crash recovery | Pamyat tests cover these paths | Not tested for full competitor products; unknown, not “absent.” |
| Project and work/personal isolation | Filesystem/exclusion/read-only protections tested; native project matching is loose | Pamyat still requires fresh sessions and deliberate handling of prior user-scoped registration; no product's plain project name should be assumed an OS boundary. |
| Secret handling/prompt injection | Recognizable-secret persistence checks and untrusted-data instructions tested | Does not sanitize all old retrieval or prove model obedience; no competitor red-team audit conducted. |
| Network/runtime dependencies | No new production services, vectors, models or dependencies | Optional cloud/model paths vary; no-key claims are source/docs observations, not packet-captured runtime proofs. |

Independent per-note terminal approval is likely material daily friction. Under
default review policy, n proposed notes require n separate terminal commands,
n visible diff/typed-fingerprint confirmations and n MCP applies, usually plus
the initial save request and a follow-up telling Claude which reviewed changes
to apply. A two-note wrap-up therefore needs two commands/two confirmations, not
one atomic transaction. Candidate ambiguity/stale edits add interactions. A tiny
one-fact capture has relatively high fixed cost. These are mechanism-derived
minimum counts, not a timed human usability study.

Mitigate by coherent note-level grouping, selective capture and clear copyable
per-proposal commands; these exist already. A short focused work session can
reuse setup/context; restarting across every minor task increases overhead.
Do not weaken review, infer approval from chat, auto-run terminal confirmation or
enable automatic policy merely to hide friction. A future safe review UI may be
valuable, but replacement approval architecture is not implemented here.

## Alternatives, recommendations and Iteration 5 readiness

Basic Memory deserves the next full isolated product trial: its documented
Markdown/Obsidian/manual-edit model may meet both goals with less bespoke code.
It has a larger current dependency stack, AGPL licensing considerations, and
untested equivalence to this user's exact approval/isolation requirements. This
evaluation does **not** establish that it is better or worse overall. Native Claude
memory is simpler if the user accepts client-managed organization and fewer
enforced review/provenance requirements; it is not demonstrated as a replacement
for this controlled work-vault design. Other conversational/vector products are
not automatically a better fit for inspectable evolving engineering notes and
evidence-grounded accomplishments. Pamyat is not preferred merely because it exists.

| Classification | Recommendation, priority | Product value | Effort | Risk |
| --- | --- | --- | --- | --- |
| Must fix before deployment | Real Claude acceptance: token usage, source-untrusted behavior, command/key permissions, employer policy, fresh work/personal separation | High | Medium | High if skipped |
| Must fix before authoritative recall/reporting | Diagnose paraphrase and multi-source misses on development/new independent judgments; disclose gaps in all answers | High | Medium | Medium |
| Must fix before strict project-isolation claims | Document native mention scope versus access control; validate exclusions/separate vault/session boundaries | High | Low–medium | High if misunderstood |
| Must fix before Iteration 5 reporting | Agree stable contribution identity, actor/date/state/evidence conventions; test changed-wording duplicate accomplishments, range completeness and missing evidence | High | Medium | High if skipped |
| Valuable improvement | Full isolated Basic Memory manual-workflow trial before committing to long-term bespoke maintenance | High | Medium | Low under fictional isolation |
| Valuable improvement | Shorten shared capture guidance and avoid reloading it; measure actual /context and /usage in coding sessions | High | Low–medium | Low if safety constraints retained |
| Valuable improvement | Improve query planning/lexical fallback using only development/new held-out data; retain abstention and explicit ambiguity | High | Medium | Medium (false positives) |
| Valuable improvement | Independently author/exhaustively judge unseen projects and alternative evidence sets; expand public subset | High | Medium | Low |
| Optional optimization | Evaluate a benchmark-only FTS5 candidate ranker behind existing evidence/revision boundary | Medium | Medium | Medium; production change needs separate approval |
| Optional optimization | Safer review UI for independent exact proposals, after a measured usability pilot | Medium | Medium–high | High if authorization weakens |
| Unnecessary complexity now | New vector DB, embeddings, LLM extraction service, background capture or agent framework based solely on these scores | Unproven | High | High operational/data burden |

The measurements justify further lexical and token-efficiency investigation, not
an automatic database/vector/approval redesign. Pamyat's local Markdown/history
storage can represent both product goals; existing fields/content preserve many
required details. Reliable professional aggregation is not yet demonstrated:
there is no typed contribution/event identity, robust semantic deduplication,
date-range completeness guarantee or model-verified attribution/reporting layer.
Keep Iteration 5 reporting unimplemented until those acceptance criteria and
retrieval limitations are addressed in a separately approved iteration.

## Verification and deliverables

- Existing production suite: **87 passed**, zero failures/skips; no existing test
  files changed. Six separate benchmark-harness tests passed.
- Original 21-question regression preserved: Recall@5/MRR@5 1.0,
  Precision@5 .235294, returned precision .970588, negatives 4/4.
- Full `npm audit`: zero vulnerabilities reported for the unchanged lockfile.
- Production package inspection excludes evaluation infrastructure, cache,
  third-party source/environments, public dataset/dialogue, private config and keys.
- All competitor/data pins, frozen fictional judgments, per-query failures,
  source/budget metrics, professional/public results, context/resource measurements,
  source hashes and reproduction instructions are in `evaluation/iteration45`.

No actual work-laptop install, employer data, personal conversations, normal Claude
configuration changes, paid AI calls, replacement architecture or Iteration 5
reporting was performed. Actual model/token billing and full competitor workflow
comparisons remain explicitly unverified. Stop after Iteration 4.5.
