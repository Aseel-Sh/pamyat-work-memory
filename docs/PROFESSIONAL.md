# Professional development in Iteration 5

Use ordinary language: “Log what I accomplished today”, “Add this learning”,
“Update my goals”, “Prepare my monthly PA update”, or “Help with my performance
review.” Claude constructs requests from known information; users need not remember
ids or fill forms. Natural routing remains a model behavior requiring live acceptance.

The existing six workflows remain. Three new commands share one conditional
professional reference:

| Command | Purpose |
| --- | --- |
| `/pamyat:goals` | Inspect/update goals, learning, growth evidence and evidence gaps. |
| `/pamyat:progress` | Weekly/monthly/quarterly/custom, project, manager and PA drafts. |
| `/pamyat:performance-review` | Sourced self-assessment for an explicit period and optional supplied questions/template. |

Reports are read-only drafts. No sending, scheduled reporting, automatic capture or
automatic saving. Explicit saves use the existing sealed capture/review/apply path,
including the local individual-approval queue. Suggestions for future development
are separate from documented commitments and agreed goals. No scores, invented
metrics, deadlines, completion percentages, praise, ratings or business impact.

## Goal architecture

Goals reuse category `professional`, configurable category folders, and normal
human-readable Markdown with append-only `pamyat-goal` JSON snapshots. There is no
goal database or competing work-log format. A supplied stable `id` identifies the
goal; distinct `eventId` values identify establishment/revision/progress events.
Capture resolves project aliases to existing registry ids. The source record wraps
the goal with version, projects, submitted evidence status/source/verification,
capture timestamp and payload hash. Capture time is not the goal's effective date.

Fictional goal field inside an ordinary sourced `capture` request:

```json
{
  "id":"validation-evidence","eventId":"establish",
  "title":"Understand validation evidence",
  "description":"Explain observed failures and known verification limits.",
  "origin":"pa","agreement":"agreed",
  "agreementEvidence":"The fictional user explicitly accepted this goal.",
  "date":"2026-10-01","status":"active",
  "successCriteria":["Explain the documented failure and isolated test method."],
  "contributions":["retry-fix"]
}
```

Required: id/eventId/title/origin. Origin is manager, pa, self, ai_suggested or
unknown. Agreement is suggested/agreed/unknown; unknown is the default. Agreed
requires recorded explicit confirmation; active/paused/completed require agreement.
Independent operator review is always required. These are submitted assertions,
not proof of a conversation or a manager's authorization.

Status: proposed/active/paused/completed/replaced/unknown (default unknown).
Optional date/startDate/targetDate are valid ISO calendar dates; target cannot
precede start. Missing dates remain missing. Other optional fields: description,
category, milestones `{id,title,status,evidence?}`, successCriteria, contributions
(stable ids), learning, evidence, feedback, progress, updateOf and replaces.
Text lists hold supplied qualitative or quantitative criteria; no percentage field
or automated goal score exists. Numeric targets are allowed only as known text.

Updates are full snapshots of known fields: preserve known unchanged values, reuse
id, choose a new eventId, supply updateOf, and append to the existing exact current
note/revision. No destructive goal-history replacement. Unknown/missing values are
not silently inherited or inferred by the backend. An undated revision makes cutoff
status ambiguous. Replacement references a different existing goal and binds its
source revision; separately review changing the old goal to replaced. Neither
record is silently modified by the other proposal. Goal completion is explicit,
never inferred from linked contributions being complete.

## Contributions, feedback and learning

Reuse the [contribution schema](CONTRIBUTIONS.md). New optional `workType` is delivery,
investigation, learning, documentation, collaboration, other or unknown. Old records
remain valid with unspecified work type. Classification is submitted information;
completed onboarding, documentation or investigation is not automatically production
delivery. A verified local fix does not prove deployment or business value.

Keep progress under one stable contribution id. A new eventId records meaningful
progress, changed status/date, learning or feedback. Repeated discussion is not a new
accomplishment. Exact task references help resolve candidates, but several genuinely
different contributions may share a ticket. Similar prose is never automatic identity.
Goal references use stable ids when resolved. Old free-text labels remain visible
as unresolved references; the backend does not guess a mapping. Conversion of legacy
work logs is optional, explicit and reviewed, retaining original prose/source.
Feedback and learning can be events in coherent histories rather than separate notes
for each trivial conversation. Link technical notes instead of duplicating them.

## Read-only MCP inventory

Configured mode has ten tools; the additive `professional` tool accepts a `request`:

```json
{"request":{"action":"report","from":"2026-10-01","to":"2026-10-31","limit":10,"maxContextChars":6500}}
```

| Action | Inputs and behavior |
| --- | --- |
| report | Explicit from/to, or period weekly/monthly/quarterly with anchor. Optional project alias, stable goal, individualOnly, actor, audience personal/manager. |
| goals | Explicit to cutoff, optional project/stable goal; declarations, origins/history, agreement and linked contributions. |
| resolve | kind contribution/goal and reference: id, exact ticket/title, or description candidate. Multiple matches remain candidates. |
| evidence | kind, exact contribution/goal reference=id, optional to cutoff; paginated event/source spans. Expand with existing read.passage. |

All accept cursor/limit (1–100) and maxContextChars bounded by server configuration.
Resolve relative dates from the client timezone and known joining/reporting dates;
ask when missing. The backend never assumes host “today”. Weeks start Monday,
months/quarters use calendar boundaries, and ranges are inclusive. Custom periods
require both endpoints; calendar anchors and explicit ranges cannot be mixed.

Aggregation reuses the complete contribution collector underlying enumeration.
Every allowed structured record is scanned before grouping/filtering; no top-k
search inventory or persistent index is involved. Events group by stable id, not
text/ticket. Exact mirrored events count once but all source references remain
available, including identical prose in distinct notes. Conflicting identities are
retained and flagged. Goal records use the same bounded Markdown parser.

Two time concepts remain separate:

- `periodEventCount`/events describe known event dates overlapping the requested
  period. Unknown-date records are unassigned and explicitly disclosed.
- `asOf` describes the contribution's full identity history through the cutoff.
  Later events, outcomes and status do not change an earlier period. Carry-forward
  planned/ongoing/blocked/ambiguous work can appear with no new period events.
  Previously completed work without period activity is omitted from routine reports.

Status rolls up only when date ordering supports it. Same-day updateOf chains can
establish order. Unlinked contradictory ties, overlapping end-boundary ranges,
missing dates/parents, backward-dated updates and conflicting event payloads yield
ambiguity. Unknown status remains uncertain. Do not count event records as separate
accomplishments or treat the completed-status count as a production-delivery count.
Individual-only/actor filters conservatively inspect the full identity history,
including other projects, so team completion cannot become personal delivery.
Historical goal links indicate documented association, not attained success criteria.

## Completeness, context limits and evidence

Follow every nextCursor using identical filters until null. pageComplete means that
the final inventory page was reached, not that all actual work was captured. Counts
are global selected identities; never add the same counts from several pages.
Snapshot hashes cover scanned source revisions, scope, registry and issues. Any
change invalidates continuation; restart instead of combining snapshots. The scan
is optimistic, not an atomic vault-wide filesystem transaction.

Compact rows cap narrative fields/events and show one initial citation, sourceCount,
detailsLimited/eventsLimited. They do not silently discard the remaining evidence:
the evidence action enumerates every distinct event/source reference, including
mirrors. Expand selected spans with path, line/endLine and revision via read.passage;
use contextLines up to 10 if original prose/next steps above the JSON is needed.
Never assume a clipped excerpt contains all qualifiers. One oversized item returns
budget_too_small instead of an empty misleading page. Narrow scope or deliberately
increase configured limits when appropriate.

Inspect completeness for skipped files, malformed/conflicting/unknown-project
records, unknown dates, legacy contribution/goal notes, unresolved goal labels,
uncertain goal status, excluded attribution, configured exclusions and capped issue
lists. Legacy-goal detection is a filename/folder heuristic, not automatic semantic
classification. Warning flags include ambiguous_status, unknown_date,
uncertain_attribution and missing_evidence. Source/evidence labels remain submitted
declarations. Never infer all activity, authenticated evidence or authoritative
reporting from a completed scan.

Manager inventories withhold contribution/goal narrative fields. Manager drafts
should use high-level known context, omit unnecessary internal details/identifiers
and keep source citations in a private review appendix. Drafts still require user
review before sharing. This is data minimization, not a sensitive-data classifier
or a security boundary against an unrestricted same-user agent.

## Organization and upgrade

Use the existing folder mappings. Optional `capture.categories.report` maps saved
summary drafts to a synthesis folder, e.g. `Work/Updates`; `professional` can map to
the existing goals folder. Saved performance drafts are ordinary reviewed Markdown,
not a new report database. No existing notes move or require migration.

Rebuild/test locally with `npm ci --ignore-scripts` and `npm test`. Update an unchanged
owned private profile using `node dist/index.js work-profile-update PROFILE --config
CONFIG` from the existing [setup guide](SETUP.md), then start a fresh work session.
Keep profile/config outside the vault. Check ten configured tools and nine skills.
No live work-laptop configuration or public push is performed by this iteration.

See [fictional reports](PROFESSIONAL-EXAMPLES.md), [measurements](ITERATION-5.md), and
the inspectable [fictional vault](../examples/professional-vault).

## Iteration 5.5 efficiency update

See [lossless context measurements](ITERATION-5.5.md). Professional clients can request
format compact: retain first-page metadata and apply itemDefaults unless overridden.
Full format remains available. Capture replies omit echoed source/diff; review retrieves
a detailed preview and local review always displays the full source/diff. Update the
owned private profile: command templates now live in operator.md, opened by the
operator on demand, rather than the ordinary coding prompt. Never run approval
through the model or treat a compact preview as authorization.
