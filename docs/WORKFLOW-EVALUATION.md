# Workflow measurements and validation

Iteration 4 uses the existing official MCP SDK client against real Pamyat stdio
subprocesses. All notes/events/people are fictional, in disposable local vaults.
The scripted client supplies correct workflow choices and request arguments; no
Claude model, billing API or external AI service runs. Local confirmation is
simulated through the trusted engine only in the test harness, never exposed
through MCP or called by a production workflow.

Reproduce after building:

```powershell
npm test
npm run workflow-evaluation
node --expose-gc dist/evaluation/benchmark.js retrieval 100
npm audit
npm pack --dry-run --json
```

Raw snapshots: [workflow responses](iteration4-workflows.json),
[unchanged fixed retrieval evaluation](iteration4-retrieval.json). Captured on
Windows/Node 24.13.1. Paths/hashes/timestamps can vary. The six traces include final
apply calls after independently simulated local confirmations; local review itself
is not an MCP call. Recall never writes. Capture previews already include metadata
and diff, so the traces do not make redundant review tool calls. A real operator
may request additional review or evidence reads.

| Fictional flow | MCP calls | Sequence | Response characters | Estimated response tokens |
| --- | ---: | --- | ---: | ---: |
| Project recall | 1 | search | 1,665 | 417 |
| Prior troubleshooting recall | 2 | search, read passage | 2,842 | 711 |
| New project fact | 3 | search, capture, apply | 2,805 | 702 |
| Existing note update | 4 | search, read passage, capture, apply | 4,163 | 1,041 |
| Organized meeting already in vault | 6 | search/read source, search/read target, capture, apply | 8,240 | 2,060 |
| Wrap-up: knowledge + individual work log | 7 | search/read target, capture, search, capture, apply, apply | 8,916 | 2,229 |

Response characters are exact `JSON.stringify(CallToolResult).length` (UTF-16),
including MCP result content wrappers and JSON escaping, not transport/JSON-RPC
framing. The raw report also records UTF-8 byte sizes (equal for these ASCII
responses), inner tool-text characters and serialized argument characters.
Estimates are `ceil(responseChars/4)`. They are **not actual model token counts,
billing or total session context**: requests, initialization/tool discovery,
reasoning, user/assistant messages, citations and skill/reference loading are
excluded. Search's own budget covers inner tool JSON, so it differs from the
serialized MCP result measurement. No latency/cost superiority claim is made.

Base persistent guidance is 2,354 characters (~589 estimated tokens). The local
profile appends a short operator-command template whose size varies with paths.
Skill files are 1,354–1,781 characters each, including frontmatter; only descriptions
are initially discoverable, and bodies/references are loaded as needed. Shared
retrieval/schema/capture/review references avoid duplicating contracts across six
skills. Loaded content can remain in session context; progressive disclosure does
not imply that consumed tokens disappear or are free.

The 73 previous tests remain unchanged and passing. Fourteen additional tests
exercise artifact/reference/schema compatibility and natural-language acceptance
case coverage; SDK alias/insufficient evidence/injection-data handling; historical
learning and honest evidence; duplicates; incremental planned meeting decisions;
unresolved/later verified troubleshooting; individual attribution; grouped partial
success/stale/approval/read-only boundaries; unavailable tools; private installation,
conflicts, traversal/junctions; Windows launch flags/environment/unsupported CLI;
and six measured traces. Static acceptance cases explicitly include avoiding
retrieval and reusing sufficient session context. These cases describe expected
model choices; deterministic tests do not prove those choices occur in a real model.

Use the [manual client acceptance checklist](WORKFLOWS.md#manual-acceptance-in-the-actual-claude-code-client)
to test natural routing, synthesis, injection resistance and operator behavior.
The frozen Iteration 2 21-query relevance judgments remain unchanged: Recall@5
1.0, MRR@5 1.0, fixed-denominator Precision@5 0.235294, returned-result precision
0.970588, negative rejection 4/4. Production retrieval, storage and capture
algorithms were reused, not rebuilt.
