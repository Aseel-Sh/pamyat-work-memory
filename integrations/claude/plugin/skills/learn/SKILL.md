---
name: learn
description: Capture durable knowledge when the user asks to remember or save useful information from the available conversation, including an explicitly supplied old conversation. Does not run merely because learning occurred.
argument-hint: "[what to remember]"
---

Use only conversation content actually available, including `$ARGUMENTS` and
explicit historical excerpts. If the old conversation is unavailable, ask for
its relevant text; never scrape account history or private client session files.
Read `${CLAUDE_PLUGIN_ROOT}/references/capture.md` and its schema reference before
submitting captures. Use the retrieval reference when finding existing notes.

Extract durable explanations, project facts, decisions and open questions. Omit
raw chat, temporary chatter, secrets and unnecessary source code/logs. Group
related facts into a coherent note-level change, separated by evidence status
when support differs. Do not promote Claude explanations to verified project facts.
Attribute code findings and test results only to inspections/executions actually
observed; include their scope and limitations. No invented source/session ids.

Search before proposing; compare plausible candidates and prefer a stable
existing note. Use update-notes for surgical edits, troubleshooting for incident
records and work-log for individual contributions. Retain unknowns and conflicts.
Use the shared review procedure and report precisely what was saved or remains
pending. A request to remember does not authorize local terminal approval.
