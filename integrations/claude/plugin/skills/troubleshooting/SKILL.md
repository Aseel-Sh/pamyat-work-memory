---
name: troubleshooting
description: Recall relevant past work-project problems during investigation, and record or incrementally update an incident only when the user asks to save its findings or solution.
argument-hint: "[project, symptoms or findings]"
---

Use `${CLAUDE_PLUGIN_ROOT}/references/retrieval.md` for project-specific recall.
Compare previous symptoms, environment/versions and solution prerequisites with
the current case; similar wording alone does not establish applicability. If
memory is weak or absent, continue authorized normal investigation and label
current findings separately from memory and general technical suggestions.
No capture occurs merely because an investigation is in progress.

When the user requests capture, read the shared capture/schema/review references.
Find the original troubleshooting note and add later findings there using a fresh
revision. Use category `troubleshooting`. Include the known project, problem,
sanitized error, environment, symptoms, attempts including failures, suspected
versus confirmed root cause, proposed versus tested solution, verification method
and observed outcome, prevention and remaining uncertainties. Omit unknown fields
or label them unknown; never invent a successful resolution. Mixed support merits
separate sourced sections/proposals, not a verified label on the whole incident.

An unresolved investigation stays unresolved with hypothesis/unverified_suggestion
and unknown/planned state as appropriate. A verified solution needs actual observed
evidence and verification details within the measured scope. Do not save full
terminal logs, sensitive config, credentials or source code by default. Preserve
failed approaches and prior history; do not create a new note for each attempt.
