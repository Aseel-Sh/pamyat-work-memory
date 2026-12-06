# Context optimization reproduction

From the local development repository with pinned 9ad213b history available:

```powershell
npm ci --ignore-scripts
npm run build
node evaluation/iteration55/prepare.mjs
node evaluation/iteration55/measure.mjs --before
node evaluation/iteration55/measure.mjs
npm test
node --test evaluation/iteration45/harness.test.mjs evaluation/iteration46/harness.test.mjs evaluation/iteration5/harness.test.mjs evaluation/iteration55/harness.test.mjs
```

Old benchmark component caches need the existing Iteration 4.5 preparation. No
third-party code/downloads are newly vendored. Fixtures are the unchanged fictional
Iteration 5 histories, plus 70/300 extra distinct fictional investigations. Compare
before.json and after.json; complete request/response arithmetic is tested. Six
existing SDK technical workflows supplement professional traces. Operator approval
is simulated only on disposable test vaults, never real data. Canonical JSON-RPC
requests include all arguments, with id normalized to 0. First-page metadata and
all source expansion calls used in each workflow are retained; local operator-only
file content is not loaded into model context. Actual Claude behavior/billing is
unmeasured. See docs/ITERATION-5.5.md for decisions, limits and complete results.
