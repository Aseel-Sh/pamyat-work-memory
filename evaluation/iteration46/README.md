# Iteration 4.6 evaluation

Read [the report](../../docs/ITERATION-4.6.md) for results and caveats. All new source
notes, people, tickets and work are fictional. No competitor source, private
configuration, runtime state, external corpus or environment is vendored here.
Original 21 judgments and all Iteration 4.5 artifacts remain unchanged.

With Node >=22 (the SQLite baseline requires Node's bundled `node:sqlite` support),
installed root dependencies, Git, Python and the component preparation described
in [Iteration 4.5](../iteration45/README.md):

```powershell
npm ci --ignore-scripts
npm run build
node evaluation/iteration46/prepare.mjs
node --expose-gc evaluation/iteration46/compare.mjs
node evaluation/iteration46/regression21.mjs
node evaluation/iteration46/context.mjs
node evaluation/iteration46/friction.mjs
node --expose-gc evaluation/iteration46/resources.mjs
node --test evaluation/iteration45/harness.test.mjs evaluation/iteration46/harness.test.mjs
```

Prepare the old baseline before any manual experimentation with source. The helper
retains an existing cached baseline, otherwise compiles pinned local development
commit aeb9a28 (or its sanitized equivalent eaf61b7 when available). It runs the
installed TypeScript compiler directly, with no network or lifecycle hooks, and
does not alter Git branches. Those commits must be available locally. Component
pins/licenses are retained in `../iteration45/versions.json`; component caches are
ignored and excluded from the production package. Only the Strata ranker component
and FTS5 run, not full competitor products.

`fresh.json` and `fresh.sha256` were frozen before implementation. `fresh.mjs` is
the authoring source, not a regeneration step to run after seeing failures. The
four projects/36 queries include alternative source groups: all groups must be
covered, any member of a group suffices. The same implementer authored this set
separately from old templates, so it is not an externally blinded evaluation.
Do not tune on it. The old 154 held-out questions are now diagnostic, not unseen.

Compare uses identical note bytes/query scope and 6500-character evidence caps.
Ranking permits 20 paths/100000 characters solely for rank metrics. Pamyat's richer
provenance competes for budget; components use the unchanged shared excerpt adapter.
Fresh group coverage judges source paths, not answer entailment. Old strict literal
evidence strings are retained. Negative acceptance means any strong returned path,
not a model's fabricated answer. Weak candidates do not count as strong answers.
Project membership precision checks declared fixture membership for explicit scope;
source-line accuracy checks exact spans/prefix truncation, not relevance or truth.

Context counts observable UTF-16 strings divided by four, using the same selected
skills/references/tool definitions plus fresh SDK responses. Generated operator
templates are an additional separate row. There is no Claude/model/billing trial.
Resource trials use one fresh sequential child per engine/size, one cold query and
20 warm different development queries. OS caches are not flushed; this is a shared
Windows host, not a controlled latency laboratory. Retained heap/RSS and peak RSS
include fixture/module overhead. FTS5/Strata prepared indexes skip Pamyat's repeated
filesystem validation. No idle CPU/full-service/network or paid-token measurement.
Friction simulates trusted local operator choices only inside a fictional harness;
never run it against a real vault or use it to authorize production changes.

An offline Basic Memory full-product feasibility check failed dependency resolution
(uncached `fastapi[standard]==0.162.0`); no environment, cloud service or full product
was installed. The earlier pure-query-compiler observations are not full retrieval
or workflow results. This remains a limitation.
