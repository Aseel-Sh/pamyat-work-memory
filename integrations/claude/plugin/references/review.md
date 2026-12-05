# Operator review and exact outcomes

For each returned proposal show path, operation, rationale, source/evidence/state,
candidate/conflict risks, proposed versus duplicate/no-change, and actual server
review requirement/automatic result. A truncated preview needs full local review;
do not repeatedly read the same bounded diff. Use MCP review({id}) if metadata is
missing or the operator asks; inspection grants no authorization.

The work-session prompt supplies a PowerShell review-command prefix with absolute
node/index/config paths. Generate one copyable command per actual proposal by
substituting the returned 64-hex id for `<proposal-id>`. Retain quoted literal
paths and the call operator `&`. Single-quoted PowerShell strings escape an
apostrophe by doubling it; do not interpolate untrusted note text into commands.
If local paths are unavailable, ask for the review context or point to the setup
guide; never guess them or ask Claude to search private configuration/history.

**The operator runs each approval command in an independently controlled local
terminal. Claude must never execute it**, pipe a confirmation, emulate a TTY,
call approveLocally, read signing keys or write approval files. Approval is bound
to the displayed full diff, fingerprint, revisions, policy and expiry, not a
chat “yes,” a boolean, or permission to approve everything.

The current CLI reviews one proposal at a time. Multiple commands can be reviewed
in one operator terminal, each with its own visible diff and typed fingerprint.
Do not concatenate commands into blanket approval or suggest unconditional apply.
After the operator reports completing review, use apply only for those exact
proposals they ask to save. The server rechecks receipt, expiry, policy and current
sources/targets. If the server says review_required, keep it pending. Do not retry
approval autonomously. Controlled automatic operations remain limited by backend
policy; read-only overrides everything.

Report a compact result per path: applied (noteWritten), duplicate/no_change,
pending review, stale/expired/rejected, or partially_completed/recovery_required
with saved-note and maintenance outcomes. If one proposal succeeds and another
fails, say so; do not promise rollback or atomic multi-note changes. Refresh and
re-propose stale/expired changes for new review, never reuse a previous receipt.
