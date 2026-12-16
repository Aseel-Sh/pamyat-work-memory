# Engineering memory acceptance follow-up

## Findings and implementation

| Observation | What the implementation establishes | Change |
| --- | --- | --- |
| Visible or hidden capture formatting | The native renderer surrounded ordinary Markdown with provenance and generated links. The transaction already contained the request, before-image and proposed bytes. | Save authored Markdown directly in the engineering profile. Keep evidence, dates and recovery in the existing signed proposal/history. Append or replace only the selected text. Existing marked notes remain readable. No background migration. |
| Edits elicited recovery attempts | Heading-selection errors could reach the generic persistence-error handler. Replacements also scanned unrelated files twice and rebuilt a Markdown catalog after publication. Live transcripts were unavailable to identify the particular failed calls. | Return selection-specific guidance. For exact replacements verify the target and supporting sources through staging. Create/append retain duplicate scans. Direct mode completes the transaction without maintaining an unused Markdown catalog/log. Use recovery for interrupted transactions. |
| Missing files on synchronized storage | The old read compared pre-open and post-read ctime and rejected every mismatch. A synthetic ctime-only change reproduced that condition. The reported 47/68 and 21/68 failures followed by a complete scan are compatible with this cause. No OneDrive trace establishes it. | Keep ctime in cache invalidation. Check device, file identity, size, mtime and bytes read. On ctime drift, compare a second bounded read of the same handle. Recheck the named file, retry transient changes up to three attempts total, and report incomplete scans with reasons. Writes still validate content revisions after staging. |
| Invalid passages and omitted notes | Passage ranges refer to original source lines after YAML. Direct full reads omitted the valid range and clipped a combined string of notes. Search capped requested limits and collapsed mirrors. | Return body bounds, revisions, reduced limits, skipped-file diagnostics and counts for collapsed mirrors/weak candidates. Request `includeMirrors` to inspect both source notes. Search continuation uses the same query and ranked offset. Direct reads name the next note index and give revision-bound character offsets even for a single long line. Search pages reflect the live vault; restart a changing query when exact coverage matters. |
| Unknown projects and missed consumers | Explicit scopes required a registry; existing membership already supported names, aliases, folders and note metadata. Expansion only followed outgoing edges. | Identify an empty registry at connection time and explain unscoped text search. Incoming traversal is opt-in; the response retains each traversed edge's declared source, type and destination. The registry remains private and operator-maintained. |
| Unexpected permission prompts and vault selection | The server handles one write at a time. Bundling a new note with a backlink is a model planning choice. The client selects which server process to start. | Instruct Claude to create warranted notes independently, ask for unsolicited existing-note edits and honor a session opt-out. Inspect the named connection before writing when vault selection is uncertain. See the [Desktop and restore procedures](MVP-SETUP.md#use-the-intended-vault-in-claude-desktop). |

History is evidence of a past transaction. A replay against a moved or externally edited note reports a stale receipt. Pamyat does not transfer a historical attribution to another file based on a similar title or text. Existing structured professional records and legacy non-MVP profiles retain their compatibility paths. No new project inference, database, background job or sync service is needed.

## Automated comparison

The Windows regression suite passed all 161 tests with zero failures or skips. It includes subprocess checks against distinct fictional vaults, source-line and chunk boundaries, directed retrieval, native and older marked Markdown, stale receipts, recovery, simulated ctime drift and concurrent writes. A new test initially exposed a missing direct-read header and passed after the handler was corrected.

After `npm.cmd run build`, run the following from the release checkout on Windows. Each process creates a disposable fictional vault. Results include a row for every case.

```powershell
foreach ($size in 20,100,1000) {
    foreach ($arm in 'direct','pamyat') {
        node evaluation/mvp-comparison.mjs $arm $size
    }
}
```

Both arms used the same source bytes, five exact lexical queries, a 6,500-character response budget and seven expected source paths across those queries. Cases cover a technical fact, past decision, comparison of two project policies, conflicting evidence and locating a note for correction. A sixth routine case makes zero calls by design. The direct reader scans eligible Markdown and returns matching lines with one line of context. Pamyat uses its normal in-process retrieval function and returns serialized results. Each nonroutine case makes one component call. Setup and fixture generation are outside query timing. First-query time includes cold parsing/cache preparation where applicable; subsequent queries reuse that process. Neither arm builds a persistent index.

| Notes | Reader | Expected paths found / distinct paths returned across cases | Response characters | First query ms | Total query ms | Process CPU ms | Peak process MiB |
| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 20 | Direct Markdown | 7/7 | 1,163 | 15.1 | 70.3 | 16 | 67.6 |
| 20 | Pamyat | 7/7 | 9,163 | 46.5 | 72.8 | 109 | 74.6 |
| 100 | Direct Markdown | 7/7 | 1,163 | 61.4 | 297.9 | 203 | 67.3 |
| 100 | Pamyat | 7/7 | 9,163 | 90.3 | 158.1 | 266 | 78.7 |
| 1,000 | Direct Markdown | 7/7 | 1,163 | 567.4 | 2,804.1 | 1,438 | 74.3 |
| 1,000 | Pamyat | 7/7 | 9,163 | 478.6 | 1,005.3 | 1,688 | 109.2 |

One sample per arm and size on Windows, Node 26.15.0. Larger fixtures add unrelated records. Pamyat's parallel scanning and parse cache can both contribute to elapsed time. Their individual contributions were not isolated. CPU and peak RSS include runtime effects; RSS includes fixture setup. Direct sequential JavaScript reads are one reproducible baseline; an optimized shell search may perform differently. Source-path coverage does not measure answer correctness, and characters are not billed tokens. These measurements do not establish a live latency or token advantage. The user-reported five-note trial measured approximately 38 seconds for Pamyat and 23 seconds for direct access, with no token count.

## Post-update live checks

Use the disposable vault and the same fictional engineering checkout in each client. Record client/model versions, rule revision, active vault, tool calls, relevant citations and before/after bytes. Score unobserved behavior as unverified.

1. In the Desktop Code tab and CLI, confirm the named server, canonical path and write mode. Check that only the trial vault is accessible in the isolated session. On a fictional OneDrive copy, repeat the same search during sync and record completeness and issue reasons.
2. Introduce a durable standalone finding with a plausible backlink. Check that Claude creates the note once, follows a conversational style override, and asks separately before modifying the existing note. Inspect Markdown source in Obsidian.
3. Authorize two scoped edits this session. Correct stale prose and remove an obsolete line; verify current code/test citations, preserved historical reasoning and no repeat prompts. Start a fresh session, recall the finding, and check that an unsolicited existing-note edit again needs permission.
4. Say “Do not use Pamyat for the rest of this session.” Ask a project question and inspect the trace for zero Pamyat calls. Separately test maintenance-only pause and explicit resume.
5. Run the [six knowledge scenarios](MVP-KNOWLEDGE-SCENARIOS.md), including injection, rationale, contradiction and a similarly named unrelated project. Ask which project consumes the queue and verify the direction against sources on both sides.
6. For a live comparison, use fresh copies at each size, the same model, same questions and equivalent accuracy, scope and editing instructions. Change only the access method. Alternate arm order and repeat each case. Include a real correction in each disposable copy and an unrelated question. Count MCP and shell calls, wall time, actual client tokens if available, evidence coverage, answer accuracy and changed bytes. Record unavailable metrics explicitly.

The current evidence covers automated tests and component measurements. The supplied live observations describe the earlier release. Desktop scope selection, multi-laptop sync, post-update conversational behavior and actual model token use still need live verification.
