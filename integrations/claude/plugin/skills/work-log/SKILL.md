---
name: work-log
description: Record individual engineering work or learning when the user asks to log a task, today's work, a completed investigation or session accomplishments. Does not generate weekly or performance reports.
argument-hint: "[contribution or known date]"
---

Read `${CLAUDE_PLUGIN_ROOT}/references/capture.md` and use category `work_log`.
Search by project, task and known event date before capture; repeated discussion
across sessions is not a new accomplishment. Extend the existing contribution
record when appropriate, with a fresh target revision.

Use a stable task title and concise fields for known date/date range, project,
objective, individual contribution, work performed, actual outcome, supporting
evidence/verification, learning, blockers, remaining work and completion status.
Use eventDate only for a known single date; a known range belongs in content.
Resolve “today/yesterday” from the client's actual local date/timezone, explicitly
stating the resolved date; ask if unavailable. Never derive work date from mtime
or capture time. For unknown dates, omit eventDate and say unknown.

Separate individual work from team achievements, planned/ongoing/completed work,
expected from actual outcomes, user-reported from verified results, and learning
from delivered engineering contributions. No invented impact, business value,
metrics, time spent, tests or accomplishments. Verification supports only the
specific activity observed. Preserve evidence and task continuity in readable
sections useful for later reporting, without implementing those reports now.

Follow the shared review procedure; report saved versus pending entries exactly.
