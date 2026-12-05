# Fictional examples and before/after notes

All projects, events, people and knowledge below are fictional. This is an
optional layout, not a required migration or scaffold:

```text
Work/
  Projects/aurora-lantern.md
  Architecture/gateway-routing.md
  Knowledge/queue-backoff.md
  Meetings/2026-11-18-aurora-review.md
  Procedures/local-build.md
  Troubleshooting/stale-credential-cache.md
  Open Questions/queue-ownership.md
  Contributions/ledger-health-checks.md
  Goals/queue-reliability-learning.md
.pamyat/                  # generated local-only bookkeeping/history
```

The example category mappings are in `config/work.example.json`. Small source
notes matching this layout are under `examples/fictional-vault`. Copy that
directory outside the source checkout and point a private `*.local.json` config
at the copy. Keep read-only until you deliberately enable reviewed writes.

## Surgical clarification

Before:

```markdown
---
# Editor comment
owner: 'Fictional Platform Team' # keep this style
custom: {reviewed: false}
---
# Gateway

## Routing

<!-- Keep this editor comment. -->
The fictional gateway dispatches requests.

## Unrelated local build
Run the fictional workspace's normal build command.
```

Claude submits `replace_section` with exact path, current revision and heading
ancestry `["Gateway","Routing"]`, plus a user-reported source. After human
review, the section body can become the following (generated ids/timestamps
shown as descriptive placeholders, not real API values):

```markdown
---
# Editor comment
owner: 'Fictional Platform Team' # keep this style
custom: {reviewed: false}
---
# Gateway

## Routing

<!-- Keep this editor comment. -->
<!-- pamyat:capture:<generated record hash> -->
Evidence status: user_reported
Implementation status: unknown
Captured at: <server UTC capture timestamp>

The fictional gateway validates envelopes before dispatching them.

Source type: user_explanation
Source reference (submitted): "Fictional operator explanation"
<!-- pamyat:end:<same record hash> -->

## Unrelated local build
Run the fictional workspace's normal build command.
```

Frontmatter and unrelated text remain unchanged. Existing notes receive no
generated frontmatter or automatic `updated` stamp through surgical capture.
The original full text is retained in the sealed local proposal/history.

## A later meeting changes a decision

Original knowledge:

```markdown
## Communication decision
The fictional service currently uses synchronous requests.
Source note: [[Work/Meetings/2026-11-18-aurora-review#Decisions]]
Event/decision date (submitted): 2026-11-18
Implementation status: implemented
```

Later, Claude reads the organized December meeting note and appends a reviewed
`decision_update`, preserving the original section above:

```markdown
## Planned queue migration
Evidence status: source_supported
Implementation status: planned

The fictional team plans asynchronous communication; deployment is not complete.

Source note: [[Work/Meetings/2026-12-01-queue-review#Decisions]]
Event/decision date (submitted): 2026-12-01
Decision update: retain earlier decisions; this record's implementation status
does not establish the current deployed architecture.
```

This illustrative excerpt omits generated markers/capture timestamp for brevity.
The later meeting source must actually exist and have a current revision for
the API request; this example does not invent a real source. `supersede` is
refused while the change is only planned. Once explicitly reported implemented
or verified, a separately reviewed supersession notice can be appended, keeping
the old source/date/text. Conflicting statements are not silently reconciled.

## Historical solution and missing evidence

An old conversation says “Clear the fictional stale credential cache and
restart the gateway worker.” If an existing troubleshooting record already has
that complete paragraph, capture returns `duplicate` without another note.
If the old conversation reports a new diagnostic experiment or implementation
state, supply that new information and a fresh revision/requestId; do not discard
the evidence change merely because the solution sentence is unchanged.

An AI explanation of why a lock convoy *might* cause latency is captured as
`hypothesis` or `ai_explanation`, with an unknown event date when none is known.
It does not become a confirmed project fact, even under a parent heading named
“Confirmed facts.” Claude must not invent verification or session identifiers.
