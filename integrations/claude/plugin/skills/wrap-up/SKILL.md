---
name: wrap-up
description: Wrap up and save useful memory only when the user explicitly requests an end-of-session summary and capture. Never runs automatically at session termination.
argument-hint: "[optional scope]"
---

For “Wrap up this session and save anything useful,” inspect only the available
conversation. Use learn for durable project knowledge/explanations, update-notes
for discoveries/decisions/questions in stable notes, troubleshooting for requested
incident findings, and work-log for meaningful individual contributions. Load only
the relevant sibling skills under `${CLAUDE_PLUGIN_ROOT}/skills/`; follow the shared
capture/schema/review references instead of introducing another capture process.

Group related findings by target note and evidence status before searching or
proposing. Reuse relevant retrieved context and alias resolutions, but obtain
fresh source/target revisions. Skip minor details, duplicate knowledge and
unsupported accomplishments. Do not save a raw conversation or pretend to access
unavailable earlier sessions. Separate source import from derived updates.

Present a short per-note list of actual proposals with rationale/path/review
status, duplicates/no-change, unresolved conflicts, and items not captured.
Each proposal has independent authorization and application; report partial
success honestly. Never invoke terminal approval or automatically trigger this
workflow via a hook, background process or session termination.
