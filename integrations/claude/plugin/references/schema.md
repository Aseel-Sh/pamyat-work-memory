# Existing MCP capture shapes

This compact reference matches src/capture-model.ts. Discover actual available
tools and server policy. Do not invent fields such as approved, confidence,
sourceId, dateRange or confirmed. Capture arguments have one `request` property.

```json
{"request":{"title":"Gateway clarification","content":"Durable, sourced summary.","category":"architecture","projects":["ALN"],"source":{"type":"current_conversation"},"evidence":"user_reported","state":"unknown","operation":"append_section","target":{"path":"Work/Architecture/gateway-routing.md","revision":"<actual current 64-hex revision>"}}}
```

The revision placeholder is illustrative only. Optional requestId is <=200 chars;
it binds one exact request, not an entire session. Title is a single line <=200.
Default policy caps content at 12000 chars (schema ceiling 50000); summarize and
respect the actual server policy. Projects are strings resolved by the registry.

Categories: project, architecture, concept, meeting, workflow, troubleshooting,
question, work_log, professional, plus locally configured categories. Read the
actual mappings from server guidance; never require the example folders.

Source: `{type, reference?, note?:{path,revision,headings?}, excerpt?}`.
Types: current_conversation, historical_conversation, meeting_notes,
technical_documentation, user_explanation, investigation. Reference is a literal
known label/path/test command, not a fetched resource or fabricated session id.
Omit reference when unavailable. Source-note revisions are current 64-hex strings;
excerpt (<=4000 chars) must literally occur in that source after normalization.
Documented code/test references outside the vault are labels; Pamyat does not
inspect those repositories or execute verification.

Evidence: source_supported (requires reference or note), user_reported,
verified_finding (requires source and verification), ai_explanation, hypothesis,
unverified_suggestion. No confirmed enum exists. State is separately unknown,
planned, implemented, verified. Verified state needs verified_finding plus actual
source and verification text (10–2000 chars); describe command/inspection, observed
outcome and scope only if actually observed. Backend records submitter-reported
verification, not independent test execution. Don't use verified for an untested fix.

Optional eventDate is a known valid YYYY-MM-DD; no inferred original dates.
Optional relevantNotes is an array of `{path,revision,headings?}`. Optional
unresolvedQuestions is an array of strings. Optional suggestedRelationships is
`[{project,type}]` using existing projects only, always reviewed and unverified.
Optional conflict is a boolean flag disclosing potential contradiction.
Optional decisionReason is an honest rationale of at least 10 characters.

Operations: create, append_section, replace_section, add_source, add_link,
decision_update, supersede, add_question, clarification, none. Existing-note
operations require exact target `{path,revision,headings?}`. replace_section
needs a unique H2–H6 heading ancestry, not H1 or a whole-note rewrite. add_source
needs source; add_link needs relevantNotes; add_question needs unresolvedQuestions.
supersede needs implemented/verified state; preserve the earlier decision.
Known source/meeting notes are append-only. Create can choose target.path only;
do not invent an existing revision for a nonexistent note.

Review: `{"id":"<actual proposal id>"}`.
Apply: `{"request":{"id":"<actual proposal id>","fingerprint":"<actual fingerprint>"}}`.
Both identifiers are actual returned 64-hex values. No content edits or approval
booleans go into apply. Never manufacture identifiers to satisfy validation.
