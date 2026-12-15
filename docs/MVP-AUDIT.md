# Pamyat engineering memory audit

This audit covers `a53772f9daf3` and the refinement on `codex/pamyat-mvp`. I reviewed the [Iteration 4 completion report](AUDIT.md#iteration-4-audit-and-completion-report) before inspecting later evaluation artifacts. The checkout already contained Iterations 4.5, 4.6, 5, 5.5 and the later vault-native work. The changes here use fictional Markdown and add no competitive benchmark runs.

## What was already in the implementation

| Requirement | Baseline | Evidence and gap |
| --- | --- | --- |
| Persistent, local-first engineering memory | Satisfied | Configured stdio mode opens an existing Markdown vault. The server works on local files and looks up notes again from a fresh connection. There is no database service, embedding process, or second model in the search and capture paths. Claude Code remains responsible for inference. |
| Relevant, automatic recall | Partial | The server guidance and Claude plugin tell Claude when to search. `retrieval.ts` ranks bounded passages, reports conflicts and weak evidence, and expands passages at a revision. The Iteration 4 SDK traces sent predetermined calls. They establish the protocol behavior but leave actual model routing unverified. |
| Project and cross-project understanding | Satisfied at the retrieval layer | `project-retrieval.ts` resolves configured names, folders, note evidence, and directed relations. Unscoped queries search across the vault. Link traversal and cross-repository reasoning by Claude still depend on available evidence. |
| Decisions, rationale, trade-offs, investigations, and constraints | Satisfied at the storage layer | `capture-model.ts` records source, evidence state and decision reason. The vault can retain historical claims with newer findings. The model supplies the engineering substance and verifies references to files outside the vault. |
| Automatic durable capture and maintenance | Partial | The previous instructions and workflows can capture on explicit request or opt-in standing authorization. `convenient` already saves some additions directly, but heuristics such as the word “decision” can force another confirmation. This was particularly awkward for architectural documentation. |
| Follow existing vault organization and style | Partial | Native capture preserves authored Markdown and raw YAML, and appends at an exact heading or note end. Existing style tests exercise plain, properties/callout, and dated layouts. The old full-read tool presents normalized metadata and body, which limits its usefulness as a style sample. Style choice and matching still require model judgment. |
| Flag potentially stale documentation when code changes | Missing for code-to-note comparison | `lint` reports stale stubs and vault health. Note revisions prevent writing from stale Markdown reads. Neither compares documentation with a changed code contract. |
| No MCP-level approval for ordinary docs and scoped chat permission for existing content | Partial | `review` requires a local receipt for writes. `automatic` has narrow eligibility. `convenient` still requires a model-submitted confirmation tied to some proposals, even when chat already authorized the session. Old workflows and defaults deliberately implement those policies. |
| Filesystem safeguards | Satisfied within the existing threat model | Exclusions, containment, symlink/junction checks, size bounds, read-only checks, stale revision checks, duplicate detection, locking, exclusive creation, and local recovery sit in the existing vault/capture path. The source and target race tests exercise changes detected before publication. |
| Minimal context consumption | Partial | Bounded BM25-style lexical retrieval, duplicate passage suppression, and revision-specific expansion are implemented. Evidence reuse depends on Claude. Iteration 4 counted serialized characters and estimated tokens with characters divided by four. Those figures exclude real inference behavior and are not actual model token counts. Later professional inventory compaction does little for the MVP tasks. |

Later reports are versioned evidence. The fictional native layouts are under `examples/vault-native`, and the [Iteration 5.5 report](ITERATION-5.5.md) covers inventory payloads. The test suite and implementation support those stated mechanisms. They leave current retrieval quality, end-to-end token cost, and answer quality open. The prior [competitive evaluation](COMPETITIVE-EVALUATION.md) remains historical.

## Follow-up review of `6bac5f7`

The commit met the lightweight storage and retrieval requirements and moved permission for direct-mode writes to Claude. Its create-and-append surface could flag a stale claim or write another one alongside it, leaving the old claim searchable. That falls short of maintaining current documentation. The follow-up reuses section replacement and adds `replace_text` for a unique excerpt of complete lines, with empty replacement text for removal. Both use the existing signed before-image, revision checks, lock, publish and recovery path.

The persistent rule covers selective recall, cross-project reasoning from dependency and contract evidence, proactive capture across sessions, existing vault style, decision rationale and trade-offs, and comparison with current code and tests. It now directs Claude to correct stale claims in place and to ask before an unsolicited change or removal unless explicitly authorized for the session. The rule has been reviewed for coverage. Live model compliance remains an acceptance check. [Pamyat rule](../integrations/claude/pamyat.md)

## Implemented changes

- **Direct engineering capture** is explicitly configured with `capture.mode = "direct"` and `readOnly = false`. The MCP tool accepts one exact vault-relative create, append, replacement, or content removal. Existing-note changes require a current revision. Creation and append reuse evidence and duplicate checks. A targeted edit uses the exact selected note and can correct wording that already appears in another note. All operations use the same integrity records, locks, atomic publication, and recovery. Conversation-level permission requires no server receipt or fingerprint.
- **Four operations** cover ordinary use. `search` finds bounded evidence, `read` can expose the original Markdown and YAML or expand a passage, `projects` shows configured relationships, and `capture` saves a single engineering change. Read-only direct configurations omit `capture`. The MVP surface omits the review queue, career workflows, and vault health tooling. Other configurations still use their existing tools and policies.
- **Persistent Claude instructions** combine selective recall, reuse of evidence, code-to-note freshness checks, milestone capture, and chat-level permission. An unsolicited new standalone note can be saved. An unsolicited change to existing content needs a chat request unless explicit permission for that scope is already active. The rules honor a conversational pause and expire session authorization on a fresh session. [Pamyat rule](../integrations/claude/pamyat.md)
- **Use the native Claude facilities** for loading instructions and granting access to exact MCP tools. Claude’s native auto memory can cover project-local preferences and learnings. Keep general coding instructions in the project’s regular rules. For a shared, human-readable engineering record with source-aware lookup, use the Markdown vault. A hook would require heuristics about relevance or evidence available only to Claude, so the MVP uses instructions and existing tools. [Claude Code memory](https://code.claude.com/docs/en/memory) · [Claude Code tool permissions](https://code.claude.com/docs/en/permissions)

See [Windows setup and live acceptance](MVP-SETUP.md).

## Verification

- The maintenance follow-up passed 19 focused tests and all 156 tests in `npm test` on Windows. The new cases cover section replacement through stdio, removal from a native capture, absence of removed text in search results, preservation of CRLF and frontmatter, ambiguous and stale edit inputs, and recovery after publication with the original note still available through history.
- On Windows with Node.js 24.13.1, `npm test` passed all 153 cases. The four new cases exercise the actual stdio tool list and relationship lookup, persistence across fresh connections, unmodified YAML and an approval-free correction, read-only and path boundaries, and preservation of an external edit made after staging. The app sandbox denied the existing junction and launcher fixtures, so the complete pass ran outside that sandbox with temporary fictional fixtures.
- All 14 existing harness unit tests passed. These validate fixtures, metrics and trace accounting. They do not add competitive measurements.
- The PowerShell setup block created the expected fictional vault and private direct-mode JSON. Claude Code was unavailable in the test environment. Installation into a live client, model routing, conversational permission, and actual answer quality remain for the live acceptance run.

## Limits

- Routing, style matching, meaningful capture, and conversational authorization depend on the model. Direct mode trusts a client allowed to call `capture`. The server cannot authenticate chat consent and cannot independently verify code references supplied by Claude. `readOnly` remains the technical option for clients that must not write.
- Freshness checks happen when Claude encounters a relevant change. Pamyat has no independent code scanner, background watcher, or repository-to-note change map. Targeted edits cover one note at a time and preserve the file. Section replacement retains the heading. Exact line edits require an unambiguous Markdown excerpt. Captured source notes and structured professional history remain protected.
- Editing the visible lines inside a native capture retires that record’s active attribution so revised text cannot inherit stale evidence labels. The signed pre-edit note retains the previous attribution. Include current sources in revised prose. Local history retains removed content for inspection and manual recovery.
- Lexical search can miss paraphrases. The project registry and dependency expansion are optional, bounded and maintained in local config. The server scans Markdown membership at query time and caches parsed files, so large-vault resource use needs measurement.
- Local proposal/history and audit files remain part of recoverable writes. They can contain note content, share the vault’s filesystem protection, and grow with capture. OS-level access by other processes and concurrent external editor races are outside MCP enforcement. Retrieved text that Claude uses as context is handled by the configured Claude service.

## Future evaluation

Use fixed fictional repositories and vault snapshots. Compare matched fresh sessions of the same Claude version with Pamyat enabled and disabled. Keep native Claude settings identical, reset memory state between trials, and record the tested version. Judge the final answers against code and tests, using source-path judgments prepared before running the prompts.

| Dimension | What to measure |
| --- | --- |
| Resource consumption | Cold and warm process startup, p50/p95 latency, peak memory, and bookkeeping growth at small, medium, and representative vault sizes. |
| Token efficiency | Actual client usage or API usage when available, MCP calls and bytes, repeated passage reads, and overhead on unrelated turns. Keep estimates labeled if real tokens are unavailable. |
| Retrieval accuracy | Recall@5, returned precision, negative abstention, and correct citations on exact, paraphrased, ambiguous and conflicting questions. |
| Cross-project reasoning | Correct dependency direction and provenance for answers that need evidence from two repositories, including a case with competing names. |
| Documentation freshness | Seed known code changes. Score which affected claims Claude flags, false alarms, and whether corrections cite the current code while preserving decision history. |
| Cross-session consistency | Capture factual and explicitly uncertain findings, restart, then query them with different wording. Check consistency, duplicates, and whether permission from an earlier session stays expired. |
| Structure adherence | Inspect actual Markdown diffs across existing vault styles. Check paths, YAML, headings, links, and preservation of unrelated content. |
| Answer quality | Blind-score correctness, completeness, source support, and decision usefulness on paired tasks. Check whether any gains justify the extra time and tokens. |
