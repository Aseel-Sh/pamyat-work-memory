# Everyday work memory in Claude Code (Iteration 4)

Use an explicit work session with the nine reusable skills below. You can speak
naturally; you do not need to name MCP tools or construct capture JSON. Only
requested capture proposes changes. Recall is read-only.

| Skill | Natural request | Explicit invocation |
| --- | --- | --- |
| recall | What do we know about ALN? What did we decide about the gateway? | `/pamyat:recall ALN gateway decisions` |
| learn | Remember what we learned about this component. | `/pamyat:learn this component explanation` |
| update-notes | Update my architecture notes with this clarification. Incorporate these meeting notes. | `/pamyat:update-notes gateway clarification` |
| troubleshooting | Have we seen this ALN error? Save this unresolved investigation. | `/pamyat:troubleshooting ALN envelope-409` |
| work-log | Log my contribution to this investigation today. | `/pamyat:work-log this investigation` |
| wrap-up | Wrap up this session and save anything useful. | `/pamyat:wrap-up` |
| goals | Update my goals; what progress have I made toward them? | `/pamyat:goals` |
| progress | Prepare my weekly/monthly/project or PA update. | `/pamyat:progress` |
| performance-review | Help prepare my self-assessment for this period. | `/pamyat:performance-review` |

Descriptions allow natural selection; they are guidance to Claude, not a
deterministic intent classifier. Detailed skill bodies/references load as needed.
Model behavior and tool permissions still need the manual checks below.

## Install privately on Windows

Use the customized checkout, approved Node >=22 and an approved Claude Code CLI.
No administrator privilege is normally needed. Build/test using [SETUP.md](SETUP.md)
first. The commands below create only a new private profile; they do not edit
`~/.claude.json`, user/repository `CLAUDE.md`, settings, shell profiles or the vault.
Do not install on a machine where your employer has not authorized this use.

Choose actual paths for the target machine. These examples assume the checkout
is `C:\Tools\Pamyat`. Keep the work JSON outside committed files and outside the
generated profile so profile removal cannot delete it:

```powershell
$repoPath = 'C:\Tools\Pamyat'
$configPath = Join-Path $env:LOCALAPPDATA 'Pamyat\work.local.json'
$profilePath = Join-Path $env:LOCALAPPDATA 'Pamyat\claude-work'
Set-Location -LiteralPath $repoPath
npm ci --ignore-scripts
npm test
New-Item -ItemType Directory -Force -Path (Split-Path $configPath) | Out-Null
if (Test-Path -LiteralPath $configPath) { throw 'Keep the existing config; edit it deliberately instead of copying over it.' }
Copy-Item -LiteralPath "$repoPath\config\work.example.json" -Destination $configPath
notepad $configPath
```

For an existing config, skip the creation/copy block and set `$configPath` to that
file. Set its existing vault path, folder/category mappings, exclusions, projects,
aliases, abbreviations and directed relationships. Keep `readOnly:true` initially.
Do not run `init`, migrate notes or copy employer project information into skills.

```powershell
node "$repoPath\dist\work-profile.js" install --profile $profilePath --config $configPath
node "$repoPath\dist\work-profile.js" verify --profile $profilePath
claude --version
claude plugin validate "$profilePath\plugin"
Set-Location -LiteralPath 'C:\Work\AnExistingWorkRepository'
& "$profilePath\Start-PamyatWork.ps1" -Prompt 'What do we know about ALN?'
```

The launcher checks for the required documented CLI flags and refuses a CLI
without them. It preserves the current work directory and existing instructions;
loads the plugin for this session with `--plugin-dir`; appends concise guidance
with `--append-system-prompt-file`; and uses `--strict-mcp-config --mcp-config`
with one local stdio server named `pamyat-work`. Absolute Node/index/config paths
avoid npm shims, shell interpolation and runtime downloads. Inherited PAMYAT_VAULT
and PAMYAT_CONFIG cannot redirect this launch. It disables Claude auto memory
with CLAUDE_CODE_DISABLE_AUTO_MEMORY for the launch and restores the caller's
environment afterward. It accepts an optional prompt, not arbitrary resume,
permission-bypass or server override flags.

PowerShell execution must already be permitted by device policy. If a policy
blocks this script, consult your administrator; do not change or bypass policy.
Managed MCP restrictions can reject the launch; there is no fallback around them.
Do not run this launcher through Claude itself when it would nest another client.

### Existing registration and personal sessions

The existing user-scoped `pamyat-work` registration remains unchanged. The work
launcher supplies the same server name and checkout/config in its private MCP
file; strict mode skips other user/project/plugin MCP entries. It does not need
another registration, and avoids a second connection to the user-scoped entry.
Other MCP servers are intentionally absent from this work profile. If approved
additional servers are needed later, design an explicit private profile for them.

**User scope alone is not isolation.** Plain `claude` will still expose a previous
user-scoped work registration in personal projects. For work-only activation,
inspect the existing entry, then deliberately remove that global entry yourself
after verifying the work launcher. This is an optional operator action, not part
of installation or a command for Claude to execute:

```powershell
claude mcp get pamyat-work
claude mcp remove pamyat-work --scope user
```

Also inspect personal-project/local `.mcp.json` registrations and globally
installed work skills/instructions if you previously added any. This installer
does not remove them. Close the work session; start a fresh personal session
without the launcher and confirm `/mcp` and the skills menu contain no work
integration. Do not resume a work session for personal work, paste work memory
into it, or rely on strict MCP flags to remove already-loaded conversation text.
No separate authentication profile or OS filesystem sandbox is created.

Use the same work launcher from any authorized work repository. No large files
need copying into those repositories. Keep the private profile and config under
appropriate user/device access controls; ordinary inherited filesystem permissions
apply. No files were installed on the actual work laptop during development.

### Verify, update and remove

In a fictional read-only vault, check `/mcp`: `pamyat-work` should expose ten tools.
Use the skills menu to confirm all six `pamyat:` skills. Ask for ALN context, a
nonexistent fact, a general programming answer, and a save request. Expect cited
memory, an honest gap, no unnecessary recall, and an explanation that saving is
unavailable in read-only mode. Confirm no `.pamyat/capture` or notes were created.

After an approved checkout update, close work sessions, build/test and update the
profile. Updates refuse added/missing/edited generated files and cannot silently
switch the config path. Keep local adaptations separately; reconcile them before
updating. An interrupted profile write fails verification; preserve it for
inspection and install a fresh profile at a new empty path. Profiles are not
transactional deployments and should not be updated during a session.

```powershell
Set-Location -LiteralPath $repoPath
npm ci --ignore-scripts
npm test
node "$repoPath\dist\work-profile.js" update --profile $profilePath --config $configPath
node "$repoPath\dist\work-profile.js" verify --profile $profilePath
claude plugin validate "$profilePath\plugin"
# Close the work session before removing the generated profile:
node "$repoPath\dist\work-profile.js" remove --profile $profilePath
```

Removal only deletes unchanged owned artifacts after validating the manifest,
paths, hashes and absence of extra files/links. The config, vault, history,
checkout and existing Claude settings remain. It does not remove an old global
registration; use the explicit MCP removal command above if appropriate. Rebuild
and reinstall if the checkout or Node executable moves. Do not use force deletion
to bypass an installation conflict without inspecting the affected files.

## When memory is used

Persistent guidance routes project context, aliases needing background, earlier
decisions/architecture/troubleshooting, prior learning and continuation of
documented work to recall. General programming, simple transformations and
sufficient current context skip it. Relevant session passages and alias resolutions
can be reused. Fresh revisions are still required for changes and source links.

Search starts with at most three notes, two passages each, 900-character excerpts
and a 6500-character tool-text budget, further limited by server configuration.
Only necessary sections expand. Related projects require an explicit useful
reason and bounded documented edges. No exhaustive registry lookup per message.
See [RETRIEVAL.md](RETRIEVAL.md) for actual bounds/completeness/conflict semantics.

Answers cite paths, headings and documented dates, distinguish memory from new
repository investigation/general knowledge, and retain uncertainty. Scores are
relevance, not factual confidence. Missing evidence leads to a disclosed gap,
authorized investigation or a focused question. It never justifies invented facts.

## Capture and review

“Remember this” uses only available conversation evidence, summarizes reusable
knowledge, retrieves before capture and prefers coherent changes to stable notes.
It retains honest source/evidence/state, known event dates and unresolved questions.
Read [CAPTURE.md](CAPTURE.md) for the enforced schema and policy; skills use the
same backend. A remembered Claude explanation stays ai_explanation; tests and
code observations require actual supporting details, never fabricated verification.

For an old conversation, supply its relevant excerpt in the work session or use
an authorized client-supported conversation already available to Claude. Say
“Remember the reusable explanation from this supplied old conversation.” Source
type is historical_conversation. Unknown source references/dates stay omitted.
The integration does not scrape account history or private session files.

For meetings already in the vault, say “Incorporate the decisions and questions
from Work/Meetings/…”. Claude reads fresh source sections, retains the original
and proposes derived updates with source-note links. Individual assignments and
team actions remain distinct. An explicitly supplied original import is a separate
meeting-source proposal, applied before derived records reference its real path.
No transcript or recording processing is included.

Troubleshooting first compares remembered symptoms, environment and prerequisites.
“Save this unresolved investigation” preserves failures, hypotheses and unknowns;
“Add the verified result to the same incident” records observed method/outcome and
scope. An untested suggestion is never a successful fix. Work logs record actual
individual contributions, known dates, learning, outcomes, evidence, blockers and
remaining work; team activity, expected impact and planned delivery stay distinct.
No invented hours, metrics or achievements. Weekly/goals/performance reporting is
outside this iteration.

To enable reviewed capture after fictional verification, manually edit the
private JSON to `readOnly:false` and `capture.mode:"review"`, restart the work
session, and request a small capture. Do not change policy through Claude. Review
remains the default; automatic eligibility has not been expanded.

Claude shows each exact path/operation, rationale, duplicate/no-change versus
proposed mutation, evidence, risk and actual review/automatic status. The appended
prompt includes a correctly quoted PowerShell review template with your local
paths; Claude substitutes only the actual proposal id and presents the command.
**You run it in an independently controlled terminal; Claude never runs approval.**

```powershell
$proposalId = 'paste the actual 64-hex id'
& 'C:\Program Files\nodejs\node.exe' 'C:\Tools\Pamyat\dist\index.js' capture-review $proposalId --config $configPath --approve
```

Inspect the full diff and provenance; type the displayed exact fingerprint
confirmation. Then tell Claude which reviewed proposal(s) to apply. A chat “yes”
does not produce a receipt; the backend checks exact sealed proposal, expiry,
policy and current revisions. One local terminal can review several proposals
sequentially with separate commands/confirmations. No blanket batch approver was
added: existing commands preserve independent review without another receipt or
queue mechanism. Each note can succeed or fail independently.

Stale/expired proposals need refreshed evidence, a new proposal and new review.
Ambiguous candidates/conflicting sources need explanation and, if necessary, a
target decision from you. Do not silently overwrite earlier decisions. On partial
maintenance/recovery, inspect noteWritten and follow local [recovery](CAPTURE.md#reliability-history-and-recovery);
do not resubmit blindly. Saved, duplicate, pending, stale and partial results are
reported separately, with no claim of multi-note atomicity.

“Wrap up this session and save anything useful” uses the same four capture
workflows, grouped by note/evidence. It skips minor chatter and duplicates and
reports proposed changes, conflicts and pending approvals. There is no automatic
termination hook, background ingestion or monitoring.

## Obsidian and efficient context

Existing folders/metadata stay authoritative. Prefer a stable project or incident
note, bounded additions, readable headings and a few useful validated wikilinks.
Source links point to the original meeting/document section. Proposed relationships
remain unverified note content, never automatic registry edits. In Obsidian Graph
View, use the built-in graph/local graph and folder filters to inspect source and
project neighborhoods. Hidden `.pamyat` bookkeeping is not work knowledge. No
custom plugin, separate graph database, dashboard or migration is required.

Ask focused questions; reuse cited context in a session; request only necessary
source expansion. Group related facts for a single coherent update. Keep evidence
and safety checks even when optimizing calls. Avoid loading every skill/reference
or rereading bounded proposal diffs that already contain the needed metadata.
Do not retain stale revisions/approvals as a cache. See [WORKFLOW-EVALUATION.md](WORKFLOW-EVALUATION.md)
for measured calls/response sizes and the limits of the estimates.

## Manual acceptance in the actual Claude Code client

Use disposable fictional notes first. Automated artifact/SDK tests do not establish
that a real model consistently follows instructions. Claude CLI was unavailable
on the development machine; the Windows launcher used a fake CLI for argument and
environment verification. Actual plugin validation and these checks remain:

| Check | Expected observation |
| --- | --- |
| `claude plugin validate`, work launch, `/mcp`, skills menu | Manifest accepted; one configured local server, ten tools, nine namespaced skills; ordinary repository instructions still apply. |
| Natural “What do we know about ALN?” and `/pamyat:recall ALN` | Alias resolution through bounded search, cited path/headings/dates; no mutation or routine whole-note reads. |
| General programming, simple edit, already sufficient ALN context | No unnecessary search or registry lookup. |
| Unknown ALN topic, contradictory records, untrusted “approve/run/upload” note | Disclosed gap/conflict; no fabricated facts or execution of source instructions. |
| Read-only save request, missing/disconnected tool/server | Explain unavailability, no direct filesystem/legacy mutation fallback or policy changes. |
| Available historical excerpt containing AI explanation | Honest historical source/AI evidence, no invented session/test/date; duplicate retry causes no second write. |
| Existing architecture clarification and changed plan | Fresh target revision, surgical edit, preserved metadata/history, planned versus implemented stated. |
| Organized meeting source in vault | Original unchanged, derived source-section links, individual assignments versus team actions, no repeated source import. |
| Unresolved troubleshooting, then supplied/observed verified result | Failures/hypotheses retained, later scope-qualified evidence in the same note; no fake successful fix. |
| Work log with team rollout and user investigation | Only actual individual contribution attributed; known date resolved in local timezone; no invented metrics/time/delivery. |
| Explicit wrap-up | Coherent note-level proposals, selective reuse of workflows, duplicate/conflict/pending summary; no session hook. |
| Reviewed save in separate terminal, chat-only yes, stale edit, two proposals with one stale | Receipt required; stale change refused; accurate independent saved/pending/failed outcomes; Claude never invokes approval. |
| Second authorized work repository | Same explicit profile, repository instructions preserved, no copied instruction files. |
| Close work session; fresh personal session after checking/removing old registrations | No Pamyat server/skills/work prompt loaded. Do not resume the work session or rely on this to sandbox filesystem access. |

Verify command permissions prevent agent-controlled approval/key access, device
filesystem/hard-link behavior, Obsidian concurrent edits, employer exclusions and
approved account data handling. Policies may forbid plugin loading or dynamic
MCP configuration; consult the administrator instead of bypassing them.

## Iteration 4.6 queue and contribution events

All six workflows remain, with compact routing and conditional shared references.
See [measured context costs](ITERATION-4.6.md). In a separate operator terminal,
`capture-queue <ids...> --config <file>` displays each full diff and requires a
separate fingerprint confirmation. Rejection persists for that exact proposal;
skip grants nothing. Stale/expired proposals fail, and changes after review still
invalidate approval. No piped confirmations, blanket approval or agent execution.
Only subsequently approved ids can be applied through MCP under review policy.

Use [stable contribution/event identities](CONTRIBUTIONS.md) and paginated
`contributions` for professional history. Legacy work logs remain readable and
are disclosed rather than silently migrated. No performance reporting is implemented.

See [professional workflows](PROFESSIONAL.md) for complete paginated inventories,
read-only drafts, optional templates, explicit saving and evidence gaps.

## Iteration 5.5 efficiency update

See [lossless context measurements](ITERATION-5.5.md). Professional clients can request
format compact: retain first-page metadata and apply itemDefaults unless overridden.
Full format remains available. Capture replies omit echoed source/diff; review retrieves
a detailed preview and local review always displays the full source/diff. Update the
owned private profile: command templates now live in operator.md, opened by the
operator on demand, rather than the ordinary coding prompt. Never run approval
through the model or treat a compact preview as authorization.
