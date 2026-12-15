# Capture arguments
capture takes {request:{...}}. Valid example (replace the revision placeholder with a fresh returned value):
```json
{"request":{"title":"Gateway clarification","content":"The user reports a routing clarification.","category":"architecture","projects":["ALN"],"source":{"type":"current_conversation"},"evidence":"user_reported","state":"unknown","operation":"append_section","target":{"path":"Work/Architecture/gateway-routing.md","revision":"<actual current 64-hex revision>"}}}
```
Required title/content/category; projects is an array of registry names/ids. Categories: project, architecture, concept, meeting, workflow, troubleshooting, question, work_log, professional, report or configured overrides. Respect local folders/content limits.
source:{type,reference?,note?:{path,revision,headings?},excerpt?}. Types: current_conversation, historical_conversation, meeting_notes, technical_documentation, user_explanation, investigation. References are known labels, not invented sessions; an excerpt must occur in the claimed note section.
Evidence: source_supported (source reference/note required), user_reported, verified_finding (source + actual verification required), ai_explanation, hypothesis, unverified_suggestion. State: unknown, planned, implemented, verified. Verified state requires verified_finding and observed verification/method/outcome; Pamyat does not execute the test.
Optional eventDate: known YYYY-MM-DD; relevantNotes:[{path,revision,headings?}], unresolvedQuestions:[string], suggestedRelationships:[{project,type}] (unverified, reviewed, registry unchanged), conflict:boolean, decisionReason (>=10 chars), requestId.
Operations: create, append_section, replace_section, add_source, add_link, decision_update, supersede, add_question, clarification, none. Existing edits require exact target path/revision; replace_section requires unique H2-H6 ancestry and cannot split a managed record. Preserve history. Source notes are append-only. add_source needs source; add_link needs relevantNotes; add_question needs questions; supersede requires implemented/verified support.
For work_log fields only, load [contribution.md](contribution.md).

review:{id}; apply:{request:{id,fingerprint?,confirmation?:{fingerprint,decision:"confirm"}}} (confirmation only in convenient mode after explicit user confirmation; see review.md). Use actual returned 64-hex identifiers; no edited content, approved flag or invented fields.

Professional goal/report fields and read-only inventory arguments are conditional in professional.md; do not load that reference for ordinary engineering capture.

Optional format:"vault_native" preserves the supplied full Markdown for creates, or a heading-free fragment for incremental updates. Existing native appends may select target.headings. Keep evidence/provenance fields separate and express relevant uncertainty naturally in content.
