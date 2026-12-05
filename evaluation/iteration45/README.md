# Iteration 4.5 evaluation harness

This directory is development-only and excluded from npm production packaging.
Production source, dependencies, retrieval/capture policies and integrations are
unchanged from `11d200a`. No real vault, employer repository, Claude history,
Claude configuration, model/API key or paid service is used.

Read [the report](../../docs/COMPETITIVE-EVALUATION.md) first. In particular, the
Strata adapter executes its **BM25/tokenizer component**, not the full product.
The upstream adapter executes the exact upstream **searchPages component** with
shared parsed pages, not upstream's end-to-end filesystem/MCP service. Basic
Memory has a four-case pure query-compiler execution only, not a retrieval score.

## Reproduction

Tested on Windows, Node 24.13.1, Python 3.13.7. Evaluation uses Node's experimental
built-in SQLite/FTS5, existing TypeScript and existing MCP SDK dependencies; no
competitor dependencies are installed. Use a development checkout, not an npm
package, and run commands from its root:

```powershell
npm ci --ignore-scripts
npm test
New-Item -ItemType Directory -Force -Path '.benchmark-cache' | Out-Null
```

Clone public sources into the ignored cache, **without installing or executing
their hooks, CLIs or setup scripts**. `versions.json` pins the expected commits.
The clone URLs below are acquisition instructions; checkout the pinned revisions
before reproduction if upstream HEAD has changed:

| Cache directory | Repository | Commit |
| --- | --- | --- |
| basic-full | basicmachines-co/basic-memory | 3a7b15366e66a7ded73f0705b28b17293a3ae65a |
| strata-full | kytheros/strata | 55e60bbf1c67821dd4f867d92d38abaec589fe9d |
| upstream | psy-op/Pamyat | 21b5b43bf6a5b72d3d1cc159086094dde257177b |
| claude-mem | thedotmack/claude-mem | b1887292f0eb8026d74f7c23f32c1ca879291e70 |
| mem0 | mem0ai/mem0 | cae3d8cda89437863e047a311688d7f44cceef60 |
| mempalace | mempalace/mempalace | b55134ee619b8b6bc8330183f88cc99112745a89 |
| longmemeval | xiaowu0162/LongMemEval | 9e0b455f4ef0e2ab8f2e582289761153549043fc |
| locomo | snap-research/LoCoMo | 3eb6f2c585f5e1699204e3c3bdf7adc5c28cb376 |

For example:

```powershell
git clone --no-checkout https://github.com/kytheros/strata.git .benchmark-cache/strata-full
git -C .benchmark-cache/strata-full checkout --detach 55e60bbf1c67821dd4f867d92d38abaec589fe9d
```

Full clones avoid the missing-blob errors encountered with partial clones on the
development host. No recursive deletion or cleanup command is required. Retain
cached sources as untrusted third-party data and review any new revision before
executing components. Do not run `strata init`, Basic Memory setup, Claude-Mem
installers, MemPalace mining, or any competitor's session-history ingestion.

Download only the pinned public LongMemEval file into the cache (277,383,467 bytes):

```powershell
Invoke-WebRequest -Uri 'https://huggingface.co/datasets/xiaowu0162/longmemeval-cleaned/resolve/98d7416c24c778c2fee6e6f3006e7a073259d48f/longmemeval_s_cleaned.json' -OutFile '.benchmark-cache/longmemeval_s_cleaned.json'
Get-FileHash -Algorithm SHA256 '.benchmark-cache/longmemeval_s_cleaned.json'
```

Expected SHA256:
`d6f21ea9d60a0d56f34a05b609c79c88a451d2ae03597821ea3d5a9678c3a442`.
No dataset dialogue is committed. MIT dataset attribution: Di Wu et al.,
[LongMemEval](https://github.com/xiaowu0162/LongMemEval); license remains in its
source/cache. LoCoMo is inspected only, with CC-BY-NC-4.0 license recorded; its
dataset is not used or redistributed here.

```powershell
node evaluation/iteration45/dataset.mjs
node evaluation/iteration45/prepare.mjs
node --expose-gc evaluation/iteration45/run.mjs
node --expose-gc evaluation/iteration45/unscoped.mjs
node --expose-gc evaluation/iteration45/public.mjs
node --expose-gc evaluation/iteration45/resources.mjs
node evaluation/iteration45/context.mjs
python evaluation/iteration45/basic-query.py
node evaluation/iteration45/summarize.mjs
node --test evaluation/iteration45/harness.test.mjs
```

Run resource trials sequentially with no other benchmark/test workloads running.
Quality runs may run independently, but resource measurements should not overlap
them. Temporary fictional/public note trees and SQLite files are removed by the
harness; cached third-party sources/downloads remain under `.benchmark-cache`.

`dataset.mjs` refuses to overwrite a changed freeze. The 194 questions, source
judgments, evidence strings and 40/154 split were fixed before results. No
production or ranker tuning followed held-out inspection. The additional raw-text
control was added after inspecting native project semantics to expose scoping
differences; it changes no judgments or ranker parameters. It must not be used to
select a flattering primary score. Source hashes and native/unscoped results are
recorded separately in `summary.json`.

Final quality runs use exactly the same notes for every adapter, with no scale
fillers. A source-parity bug in the initial harness was corrected and those
quality artifacts regenerated; corpus judgments and ranker parameters did not
change. The six harness tests include checking actual written source count.
Some frozen source judgments are intentionally retained despite discovered valid
alternative sources; see the report's non-exhaustive-judgment limitation. Do not
reinterpret a missed intended path as proof of an incorrect answer.

## Artifacts and boundaries

- `engineering.json`, `freeze.json`: fictional corpus, queries, judgments and hash.
- `versions.json`: exact source/data pins, licenses and component hashes.
- `results-engineering.json`: native/project-scoped queries, 194 × four adapters.
- `results-unscoped.json`: same questions, all sources, Pamyat registry disabled,
  no supplied project filters for any adapter.
- `results-public.json`: 14 deterministic LongMemEval-S question selections,
  preserving every session/turn in each selected haystack; source-session metrics.
- `results-resources.json`: sequential fresh child per adapter/100/1000/5000 notes.
- `results-context.json`: measurable strings and estimated context inventory.
- `results-basic-component.json`: four pinned pure query-compiler executions.
- `results-original21.json`: preserved original relevance regression results.
- `summary.json`: aggregate comparisons, failures, scope spill and source hashes.

Rank metrics use unique source paths and binary relevance. Recall is macro over
positive questions; Precision@5 always divides by five; MRR uses first relevant
source in top 20; nDCG@20 uses binary DCG/ideal DCG. Negative rejection is reported
separately, never counted as positive recall. No score is an answer-correctness or
truth-confidence measure. Professional records and double-counting tests evaluate
evidence retrieval, not generated reports or actual counting correctness.

Native Pamyat scope admits project mentions, while other component adapters use
fixture project metadata; this distinction is a measured product behavior. The
raw-text control removes both registry and explicit scope for a cleaner ranker
comparison. Pamyat native rankings permit 20 results and 100000 response characters
for R@20 (benchmark configuration only). Realistic evidence retrieval uses a
6500-character serialized budget. Other adapters get the same sources/query/scope
inputs and a 6500-character path/text array. Metadata overhead and excerpt behavior
differ: Pamyat includes richer provenance/two passages, upstream uses its native
160-character snippet, other rankers use a shared query-overlap paragraph window,
up to 900 characters per note. No adapter receives gold sources for excerpt choice.

Evidence coverage requires all predefined literal evidence strings for a judged
source in its returned text. This is strict supporting-text coverage, not semantic
entailment. `attributedEvidencePrecision` is relevant-path precision, not proof of
correct actor attribution. Public sessions have source labels but no new passage
gold: public evidenceCoverage duplicates budget source recall and must not be
reported as independent passage/answer accuracy.

Cold means first query in a fresh engine after fixture writing/index construction;
OS cache is not flushed. Warm median/p95 use 20 subsequent different development
queries; there is one cold trial per adapter/size. SQLite/Strata/upstream operate
on prepared in-memory data; Pamyat revalidates the filesystem. Index/build time is
separate, and peak process RSS includes fixture creation/shared dataset/module
loading. These are operation timings, not comparable full-product latency SLAs.
No resource measurements for unexecuted competitor services are fabricated.
