# Deliberate capture procedure

Read [schema.md](schema.md) before constructing arguments and
[review.md](review.md) when presenting a proposal or applying after operator review.
Use [retrieval.md](retrieval.md) for candidate searches. These are the existing
backend contracts, not a second storage or orchestration system.

1. Confirm the user requested capture. If server guidance is read-only or policy
   read_only, explain capture is unavailable. Offer a concise unsaved draft if
   useful; never edit config, use legacy write/log/rename, shell-write the vault
   or create receipts to bypass it. Missing capture tools: report the limitation.
2. Extract reusable knowledge from available evidence, excluding secrets, raw
   chats, full logs and unnecessary code. Keep employer vocabulary in the server
   registry. Group related facts for one stable note; separate differing evidence
   statuses. Review supplied old conversations only when actually available.
3. Retrieve before proposing; reuse relevant session results where appropriate.
   Compare candidates semantically, not by rank alone. If evidence/candidates
   conflict, disclose it. An ambiguous target needs clarification. Do not create
   fragmented notes to evade candidate review. A deliberate separate new note
   despite candidates needs operation:create and an honest decisionReason.
4. For updates and source/relevant-note links, freshly read each exact path and
   relevant section with its current revision. Carry heading ancestry for a
   specific section; preserve original source, frontmatter, formatting and
   history. Use append/clarification for additions, decision_update for changed
   plans, supersede only with supported implementation and review. Never replace
   an entire note; bounded replace_section is exceptional and must preserve any
   still-relevant history inside the selected section. Meeting sources stay intact.
5. Call capture with one `{request:{...}}` per note-level change. Use actual enums,
   honest provenance and a fresh requestId for a changed request (or omit it for
   backend canonical idempotence). Retry an identical request unchanged. Retain
   unresolvedQuestions. Proposed relationships remain unverified suggestions;
   never update the registry. Link only useful current source/relevant notes.
6. Present actual returned status. Duplicate/no_change means no new write.
   review_required with candidates means compare/clarify, not saved. proposed
   means pending. Automatic eligibility comes only from the configured backend;
   do not relax it or assert eligibility from your own judgement. An automatic
   applied result may already be saved; inspect it before any second apply.
7. Follow review.md, then report exact saved paths and pending/conflict/skipped
   items. Separate proposals can partially succeed; they are never a batch
   transaction. On stale/expired proposals refresh evidence and make a new
   proposal for new review. On recovery_required/partial maintenance stop retries,
   preserve noteWritten truth and direct the operator to documented local recovery.
