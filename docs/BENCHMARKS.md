# Iteration 2 benchmark and retrieval evaluation

All data is fictional. Fixed corpus/relevance judgments are in
`src/evaluation/fixture.ts`; the frozen Iteration 1 ranker, Vault and parser are
`src/evaluation/baseline*.ts`. Production does not import baseline modules.

## Method

Windows, Node 24.13.1, npm 11.8.0. Each engine/size uses a separate process with
`--expose-gc`, a newly generated temporary vault, one cold-engine query, three
warm queries and the same 21 evaluation queries. Cold means fresh process and
document cache; the OS cache is **not** flushed (fixture creation itself warms
disk pages). Warm latency is the median of three measured queries, not a p95.
Final before/after runs used the same unrestricted host context, sequentially.
CPU load and OS caching still vary; these are local measurements, not an SLA or
a statistically rigorous multi-run latency distribution.

Vaults contain nominally 100, 1000 or 5000 Markdown files, including one excluded
note; the remaining filler notes are deterministic ~1 KB office records. The
fixed core includes a long mixed-topic handbook, interconnected/independent
projects, architecture, technical identifiers, meetings, changed decisions,
explicit conflicts, troubleshooting, work logs, duplicate filenames and notes
without frontmatter. Exclusions/security are also tested independently.

An initial baseline was captured **before** changing the architecture. Its
restricted-host results are preserved in `benchmark-baseline-initial.json`:
5000-note cold 2048 ms, warm 1865 ms. This justified evaluating a cache. Do not
compare those times directly with the unrestricted final run. The final
comparison below remeasures the frozen baseline under matching conditions.

## Latency

Milliseconds, rounded to one decimal:

| Notes | Baseline cold | Iteration 2 cold | Baseline warm median | Iteration 2 warm median |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 35.5 | 58.8 | 19.0 | 12.1 |
| 1000 | 203.1 | 255.0 | 178.2 | 79.0 |
| 5000 | 976.9 | 1121.5 | 854.0 | 359.1 |

At 5000 notes, warm latency is approximately 58% lower; cold latency is about
15% higher. Token/heading preparation, file validation and richer ranking add
cold work; reusing parsed/derived documents saves repeated work. A database or
persistent inverted index was not justified for this iteration: subsecond warm
queries at this scale suffice to establish the local foundation, while the
remaining cold/metadata cost is explicitly reported for work-laptop validation.

## Memory

MiB, rounded. RSS peak is process-lifetime `resourceUsage.maxRSS`, including
fixture generation; retained heap is `heapUsed` after GC following the query
sequence. Neither is a continuously sampled pure-search allocation peak.

| Notes | Baseline peak RSS | Iteration 2 peak RSS | Baseline retained heap | Iteration 2 retained heap |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 76.5 | 76.8 | 10.7 | 11.4 |
| 1000 | 213.2 | 110.8 | 11.1 | 16.9 |
| 5000 | 322.8 | 260.8 | 17.0 | 40.6 |

At 5000 notes, measured peak RSS is about 19% lower but retained heap is about
24 MiB higher. That is the explicit cache tradeoff. The 32 MB default cache
accounts for source bytes plus 1024 bytes/document, not exact heap bytes. Token
sets, parsed objects and runtime state add overhead; all documents for one scan
are still held during ranking. `maxCacheBytes:0` disables retained caching.
Raw JSON also records before/after RSS and heap before the post-query GC.

## Retrieval quality

The 21 questions and expected sources were fixed before the new ranker was
implemented. Seventeen have relevant sources; four require no returned evidence
(including one ambiguous multi-project question). Results are ranked at note
level so multiple passages from one note count once. Scores below are identical
at all three vault sizes.

| Metric | Iteration 1 | Iteration 2 |
| --- | ---: | ---: |
| Recall@5 (macro over positive questions) | 0.853 | 1.000 |
| Precision@5 (fixed denominator 5) | 0.200 | 0.235 |
| Precision of actually returned top-5 sources (macro) | 0.375 | 0.971 |
| MRR@5 (positive questions) | 0.765 | 1.000 |
| Correct no-evidence/ambiguity handling | 0/4 | 4/4 |

Fixed-denominator Precision@5 has a maximum of 0.235 on these judgments because
most questions have only one relevant source. The separate returned-source
precision shows how much weak material is avoided. Iteration 2 still returns
one irrelevant secondary work-log hit for the circuit-breaker threshold
question; it has lexical overlap but not the answer. Expected sources are
author judgments, not externally reviewed ground truth; a small synthetic
dataset and top-source success do not prove real-world understanding or answer
correctness. Related sources and explicit conflicts must still be read in
context by Claude.

The largest serialized search response in this evaluation is 2627 UTF-16
characters (about 657 tokens using the documented estimate). The configured
default allows 16000 characters. This character count includes JSON evidence,
source metadata and budget fields, not MCP framing. No whole vault is returned
to Claude. Source scanning and model-context size are separate concerns.

## Reproduce

```powershell
npm run benchmark -- baseline
npm run benchmark -- retrieval
```

Both commands build and emit JSON to stdout. To write clean JSON artifacts
without npm's script header, run `npm run build` followed by:

```powershell
node --expose-gc dist/evaluation/benchmark.js baseline | Set-Content docs/benchmark-baseline.json -Encoding utf8
node --expose-gc dist/evaluation/benchmark.js retrieval | Set-Content docs/benchmark-retrieval.json -Encoding utf8
```

Run both commands in the same host/sandbox context. No external network access
or persistent cache is used. Temporary fictional vaults are deleted afterward.
Machine-readable final reports: [baseline](benchmark-baseline.json) and
[Iteration 2](benchmark-retrieval.json). The initial pre-architecture report is
[preserved separately](benchmark-baseline-initial.json). Reruns overwrite report
artifacts only when explicitly redirected as shown.

## Iteration 3 retrieval regression

The fixed 21-question dataset is retained in the full capture regression suite.
An additional 100-note evaluation is recorded in
[iteration3-retrieval.json](iteration3-retrieval.json): Recall@5 1.000, MRR@5
1.000, fixed-denominator Precision@5 0.235, returned-source precision 0.971 and
correct no-evidence/ambiguity handling 4/4. Source rankings are unchanged.
This is a quality regression check, not a new matched-host 100/1000/5000 latency
comparison; the Iteration 2 timings above remain historical measurements.
Iteration 3 returns longer full-content revision tokens and explicit capture
evidence annotations, still within the configured context budget.
