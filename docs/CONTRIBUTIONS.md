# Structured professional contribution events

Iteration 4.6 extends the existing `work_log` capture request. Markdown remains
authoritative; no database, migration, automatic extraction or reporting is added.
Existing unstructured work logs still work. The `contributions` MCP tool enumerates
structured events without lexical ranking and discloses uninterpretable legacy logs.

Use a stable, supplied `contribution.id` for one task/accomplishment and a distinct
`eventId` for every progress update. Neither is derived from wording or conversation
hashes. Identifiers allow letters, numbers, `.`, `_`, `:`, `-`, up to 128 characters.
Optional task references surface deterministic duplicate candidates; they do not
prove two accomplishments are identical. Semantic comparison remains review work.

Fictional initial capture (with normal retrieve-before-write comparison):

```json
{"request":{
  "title":"Beacon certificate validation",
  "content":"Fictional Dev added isolated certificate tests. Production impact is unknown.",
  "category":"work_log","projects":["CBN"],
  "operation":"create",
  "decisionReason":"A separate individual task was compared with the architecture notes.",
  "source":{"type":"current_conversation"},"evidence":"user_reported",
  "contribution":{
    "id":"beacon-cert-tests","eventId":"investigation-1",
    "taskReference":"FICTION-42","actor":"Fictional Dev",
    "attribution":"individual","date":"2026-11-18","status":"ongoing",
    "individualContribution":"Added isolated certificate validation cases.",
    "skills":["Certificate validation"],"goals":["Understand trust boundaries"]
  }
}}
```

The example CBN registry entry must exist in the local config. Canonical project ids
are written to both managed record Projects and the contribution record. Capture
stores readable prose/identity plus a `pamyat-contribution` fenced JSON record with
`version:1`, `contribution`, `projects`, submitted `evidenceStatus`, optional source
and verification, capture timestamp, and a payload hash for exact deduplication.
The hash is not contribution identity. Capture time is never used as event date.

| Contribution field | Meaning |
| --- | --- |
| `id`, `eventId` | Required stable task and unique progress-event identities. |
| `taskReference`, `actor` | Optional exact ticket/PR reference and known actor. |
| `attribution` | individual, team, shared, unknown (default). |
| `date` OR `dateRange:{start,end}` | Optional valid ISO calendar date(s); range is inclusive. |
| `status` | planned, ongoing, completed, blocked, unknown (default). |
| `individualContribution` | Known personal part; team delivery remains separate. |
| `outcomes`, `evidence`, `skills`, `feedback`, `goals` | Optional string lists; missing information stays missing. |
| `relatedEvents`, `updateOf` | Optional event references; updateOf must exist under this same id. |

Professional events always require individual local review, including under an
otherwise automatic policy. For a progress update, read the existing note, reuse
`id`, choose a new `eventId`, optionally set `updateOf`, and use `append_section`
with the exact target path/current full revision. Changed wording under the same
event id returns `review_required`; exact repeated payloads return `duplicate`.
Changed dates/status are new events, preserving the earlier declaration. Capture
refuses section replacement of structured contribution history. Manual edits remain
possible in Obsidian; enumeration flags conflicting event identities. No automatic
merging, latest-status rollup or final review generation is implemented.

Date enumeration:

```json
{"from":"2026-11-01","to":"2026-11-30","project":"CBN","limit":25,"maxContextChars":12000}
```

Call `contributions` repeatedly with the same filters and each returned `nextCursor`
until it is null. The tool scans every allowed note and sorts by id/eventId/path/line;
date ranges use overlap, not top-k search. Returned entries include source path,
one-based line, full-content revision and the structured record. Total counts events,
not distinct accomplishments. Do not sum them as independent accomplishments.
Identical mirrored events collapse with a warning; conflicting payloads remain
visible. Conflicts are detected before date/project filtering, so inconsistent dates
cannot hide an identity conflict. Changing any scanned source invalidates the cursor
(`stale_cursor`); restart rather than mixing snapshots. This is optimistic snapshot
validation, not an atomic filesystem transaction across the whole vault scan.

Inspect `completeness`: scanComplete, recordsWellFormed, dateRangeComplete,
unknownDateCount, outsideRangeCount, legacyCount/legacyPaths, issues, exclusions and
truncation flags. Unknown-date events remain in range results with disclosure.
Legacy journal/work-log/contribution-named notes are disclosed even when their
project/date cannot be inferred; their list is vault-wide and capped at ten.
Malformed/oversized/sensitive records are withheld with a sanitized issue. Hidden,
reserved, excluded and unreadable notes cannot be claimed as covered. Completeness
means only the allowed structured scope, never all actual work or all legacy notes.
Even a complete page needs further cursor pages. If one record or completeness
metadata cannot fit, `budget_too_small` requires a larger configured limit.

Capture identity matching conservatively refuses malformed professional records
anywhere in the scanned allowed scope; repair or deliberately exclude them first.
The backend checks recognizable secrets but cannot identify every sensitive fact,
verify work outcomes, infer personal attribution or authenticate manually edited prose.

## Iteration 5 extension

Optional workType is delivery/investigation/learning/documentation/collaboration/
other/unknown. Existing records remain valid without it. New enumeration entries
include exact record endLine and preserve mirrored source citations in sources;
counts remain deduplicated events. Read-only grouping, cutoff semantics, goals,
professional workflows and completeness rules are in [PROFESSIONAL.md](PROFESSIONAL.md).
