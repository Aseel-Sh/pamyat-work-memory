# Iteration 5 deterministic evaluation

No Claude model, real workplace data or external AI service participates. Expected
identities/statuses/filter results are fixed in expected.json. Source fixture hash
pins the entirely fictional multi-month notes authored in
src/evaluation/professional-fixture.ts; examples/professional-vault contains readable
copies. There are no third-party datasets, downloads or new benchmark dependencies.
Original Iteration 4.5/4.6 fixtures, judgments and artifacts remain unchanged.

```powershell
npm ci --ignore-scripts
npm test
node evaluation/iteration5/evaluate.mjs
node evaluation/iteration5/regression.mjs
node --test evaluation/iteration45/harness.test.mjs evaluation/iteration46/harness.test.mjs evaluation/iteration5/harness.test.mjs
npm audit
npm pack --dry-run
```

The earlier harness requires its existing pinned benchmark-only caches prepared
per iteration45/README.md. No broad competitor or retrieval optimization is added.
Root dependencies suffice for Iteration 5 SDK evaluation and regression.

The driver runs real local MCP calls. Trusted local operator confirmation is
simulated only through the engine on disposable fictional vaults. It never calls
approval commands or real notes. Reports remain deterministic inventories, not
generated prose. Manually authored report examples illustrate intended wording;
natural routing, actual report quality and model prompt-injection resistance are
unverified while Claude CLI is unavailable on PATH.

Context methodology matches 4.6: observable UTF-16 strings, ceil(chars/4), including
base/server routing, discovered skill descriptions, selected full skill/reference
files, used tool definitions and serialized SDK responses. Generated operator
templates are separately included. Tool arguments are counted separately but not
in these estimates. Prompts/history, synthesis, reasoning, caching, client formatting
and actual billing are not measured. Both deferred/used-schema idle estimates and
an eager-all-definitions idle estimate are reported. No claim of zero coding overhead.

Weekly/monthly/review scenarios include all required inventory pages and relevant
goal enumeration; review additionally expands one selected verification source.
The 77-identity stress case deliberately requests the complete broad month and
includes every page. Context scales with requested evidence. Compact rows expose
limits; all distinct citations remain accessible through evidence pagination.
Latency values are one untuned shared-host SDK run, not a performance SLA.
