# Work-laptop setup (PowerShell)

Use this customized checkout, not `npm install -g github:psy-op/Pamyat`, which
installs unmodified upstream. Copy the checkout/commit to the work laptop using
an approved method, or use the separately sanitized public repository. Do not push this local development branch directly.
No real vault contents are needed to build or run tests.

## 1. Install and verify locally

Install an approved Node.js version >=22 and Claude Code. This iteration was
tested on Windows with Node 24.13.1 and npm 11.8.0. Git is needed if cloning.

In PowerShell, set the checkout path for that machine. The path below is a portable example:

```powershell
$repoPath = 'C:\Tools\pamyat-work-memory'
Set-Location -LiteralPath $repoPath
node --version
npm ci --ignore-scripts
npm test
```

`npm test` compiles `dist` and runs all tests. Tests only use temporary fictional
vaults. The junction test requires permission to create a Windows junction; a
restricted sandbox may deny this even when normal PowerShell permits it.
For a build without tests: `npm run build`. Do not use `npm start` to register a
server: Claude Code should launch the stdio process itself.

## 2. Configure the existing vault

```powershell
Copy-Item -LiteralPath "$repoPath\config\work.example.json" -Destination "$repoPath\config\work.local.json"
notepad "$repoPath\config\work.local.json"
```

Edit `vaultPath` to the existing vault's absolute path, for example
`"C:/Users/YourName/Documents/Work Vault"`. Forward slashes avoid JSON escaping
problems. Set `folders` to your existing folder names, review exclusions, and
replace the fictional project registry with your own local project ids, names,
aliases, abbreviations and relationships. Keep `readOnly: true` for the first
connection. The real local config is ignored by Git.

**Do not run `pamyat init` on an existing vault.** Nothing needs to be moved,
renamed, scaffolded, or imported. Opening a vault creates no files. Mapped
folders are created only when a new page is explicitly written after enabling
writes. Unmapped types use upstream folder defaults.

Minimal configuration:

```json
{
  "vaultPath": "C:/Users/YourName/Documents/Work Vault",
  "readOnly": true,
  "folders": {"entity": "Projects", "concept": "Knowledge"},
  "excludeFolders": ["Personal"]
}
```

Defaults: `readOnly: true`, no projects/exclusions/folder overrides,
`indexPath: ".pamyat/index.md"`, `logPath: ".pamyat/log.md"`. Project aliases,
abbreviations and relationships default to empty arrays. Unknown fields are
errors to catch misspellings. Relationship types are arbitrary nonempty labels;
targets must be configured project ids. Names resolve case-insensitively and
cannot collide across projects. Relative `vaultPath` is resolved against the
config file, not the launch directory. Vault-relative settings use `/` and no
traversal; excluded folders identify exact relative subtrees.

Vault precedence: `--vault`, then `PAMYAT_VAULT`, then config `vaultPath`.
Config precedence: `--config`, then `PAMYAT_CONFIG`. With no config, upstream
`serve --vault` behavior remains write-enabled with root index/log files.
Check inherited environment variables if a different vault opens unexpectedly.

Read-only local health check (prints findings; writes nothing):

```powershell
node "$repoPath\dist\index.js" lint --config "$repoPath\config\work.local.json"
```

Lint applies upstream conventions and may report missing links or metadata in
an ordinary Obsidian vault; findings do not require a migration.

## 3. Register the local stdio server in Claude Code

For Iteration 4 everyday workflows, prefer the explicit work-session installation
in [WORKFLOWS.md](WORKFLOWS.md#install-privately-on-windows). It reuses this checkout
and the `pamyat-work` name without editing global configuration. The optional
user-scoped registration below is compatible, but makes the server available
across personal projects too; it is **not session isolation**. The workflow guide
explains checking/removing an existing global entry after verifying work activation.

Run this in PowerShell outside a Claude Code session:

```powershell
$nodePath = (Get-Command node).Source
claude mcp add --transport stdio --scope user pamyat-work -- $nodePath "$repoPath\dist\index.js" serve --config "$repoPath\config\work.local.json"
claude mcp get pamyat-work
```

Using `node.exe` directly with absolute argument paths avoids a global npm shim,
shell wrapper or runtime package download. `--scope user` makes this available
to your Claude Code sessions for the current OS user. If the name already
exists, inspect it with `claude mcp get pamyat-work`; update by removing that
entry (`claude mcp remove pamyat-work --scope user`) and running the add command
again. Do not start a second manual `serve` process for this registration.

Equivalent stdio entry for an MCP client that accepts JSON (replace all paths):

```json
{
  "mcpServers": {
    "pamyat-work": {
      "type": "stdio",
      "command": "C:/Program Files/nodejs/node.exe",
      "args": [
        "C:/Tools/Pamyat/dist/index.js", "serve",
        "--config", "C:/Tools/Pamyat/config/work.local.json"
      ]
    }
  }
}
```

Claude Code's official [MCP setup documentation](https://code.claude.com/docs/en/mcp)
describes stdio registration, scope and server status. Restart Claude Code after
registration/config edits, open `/mcp`, and confirm `pamyat-work` is connected.
An actual Claude Code connection was not tested on the development machine
because Claude Code is not installed; the built process was tested with the
official MCP SDK client instead.

## 4. Verify read-only operation, then enable writes deliberately

Ask Claude Code to list Pamyat tools, call `projects`, resolve a project using
an abbreviation, call `search` with that project, and `read` one returned note.
Expect ten tools in configured mode: `search`, `read`, `link` (backlinks only),
`lint`, `projects`, `capture`, `review`, `apply`, `contributions`, `professional`. Legacy mode without JSON work
configuration retains seven. The same server registration is used; restart
Claude Code after rebuilding.
For duplicate filenames, use the exact relative `.md` path shown in search.

For the shipped fictional registry, direct MCP arguments are:

```json
{"name":"projects","arguments":{"name":"ALN"}}
{"name":"search","arguments":{"project":"ALN","query":"launch"}}
{"name":"read","arguments":{"ids":["Work/Projects/Example.md"]}}
```

Replace the project and note path with valid entries for the configured vault.
The examples do not imply those notes exist. Read/search/projects/lint create
no notes, index or log. A write/log/rename request must return a read-only error.

After reviewing [SECURITY.md](SECURITY.md), back up the vault, set
`"readOnly": false` in the local JSON and restart the MCP server through Claude
Code. Capture defaults to review mode. Submit a small fictional `capture`
proposal, inspect it and approve it in the separate local terminal described in
[CAPTURE.md](CAPTURE.md), then apply it through MCP. Inspect the note plus
`.pamyat/index.md` and `.pamyat/log.md`. Configured legacy write/log/rename are
blocked even after enabling writes. Existing root
`index.md` and `log.md` remain user-owned with this configuration. Remove the
fictional test note manually when finished; there is no delete MCP tool.

Pass the current full-content `revision` from a fresh `read` or search passage
for configured updates. A vault lock serializes Pamyat writers; external Obsidian
edits do not honor it. Avoid editing the target during apply. `expectedMtime`
remains a legacy-only compatibility feature, not configured authorization.
Reverting to read-only does not delete files written earlier.

## 5. Verify Iteration 2 retrieval

Rebuild this checkout with `npm ci --ignore-scripts` and `npm test`, then restart
the configured MCP server through Claude Code. Existing local configuration
remains valid; optional `retrieval` settings and defaults are shown in
`config/work.example.json`. Keep `readOnly:true` while evaluating retrieval.

Ask Claude to find a documented project decision using an alias inside a
question, cite the returned `path`/headings/lines, and expand one passage using
its revision token. Also try an exact quoted phrase and an intentionally absent
technical term. Expect `insufficient_evidence` for the latter, rather than an
invented explanation. For cross-project work supply `projects`; related projects
require `includeRelated:true`. Inspect `completeness` before treating any result
as exhaustive. See [RETRIEVAL.md](RETRIEVAL.md) for all arguments and examples.

Full notes remain available through `read.ids`; response caps can truncate long
notes with a visible notice. Expand source line ranges to read further. Labels
and dates require explicit note evidence, and lexical scores are not confidence.
Existing clients that parse the former search bullet text should now parse JSON
`results` from the MCP text content.

Reproduce fictional benchmarks separately (these create temporary vaults only):

```powershell
npm run benchmark -- baseline
npm run benchmark -- retrieval
```

Each command runs 100/1000/5000-note trials in separate child processes.
`baseline` uses frozen Iteration 1 modules solely for comparison. Run both in the
same host/sandbox context on the work laptop. Results vary with filesystem,
device policies and cache state; measured “cold” means fresh process/document
cache, not a flushed OS disk cache. No elevated privileges are needed for normal
benchmark use; test junction creation may be blocked by a restricted sandbox.

Manual work-laptop checks still required: actual Claude Code `/mcp` connection,
project vocabulary/exclusions, realistic latency and memory under device policy,
and the client account's work-data handling settings. No real work data was used
or target-laptop configuration changed during development.

## 6. Enable Iteration 3 capture deliberately

Read [CAPTURE.md](CAPTURE.md), [fictional before/after examples](CAPTURE-EXAMPLES.md)
and the updated security limitations before using actual work data. Existing
JSON remains valid: `readOnly:true` still wins, and enabling writes defaults to
`capture.mode:"review"`. `config/work.example.json` includes optional category
folder mappings; no migration or new folders are required until a new note is
actually applied. A small optional vault is in `examples/fictional-vault`; copy
it outside this source checkout for a disposable trial.

The routine flow is Claude `capture` → `review`, operator terminal review and
confirmation, then Claude `apply`. Source references/event dates must be supplied
honestly, and existing target/source notes need current full 64-character
revisions. There is no MCP `approved:true` authority or automatic conversation
history access. For meetings, keep the original source note and link derived
knowledge to its path/revision/section.

```powershell
$proposalId = 'paste the id returned by capture'
$configPath = "$repoPath\config\work.local.json"
node "$repoPath\dist\index.js" capture-review $proposalId --config $configPath --approve
```

Run that in an independently controlled operator terminal. Inspect the full diff
and source information, then type the exact fingerprint prompt. A client with
unrestricted shell access can emulate a terminal: verify Claude Code command
permissions rather than treating TTY presence as proof of a human. The local
key/proposal seals protect integrity within the MCP boundary, not against a
same-user unrestricted agent or local attacker.

Verify the capture date versus event date, source linkage, surgical formatting
preservation, duplicate retries, and the local history/recovery commands on the
work laptop. Test filesystem hard-link publication and Obsidian edit behavior
using fictional data first. Keep `.pamyat/capture` private and intact; it contains
prior revisions and the integrity key. Do not commit it to Git or point tools at
real vault data without the appropriate work permissions. Iteration 4 supplies
opt-in [Claude skills and a private Windows launcher](WORKFLOWS.md), with read-only
initial verification, update/removal and manual acceptance instructions. No actual
work-laptop installation, automatic hook, transcript workflow or external
integration was performed during development.

## Iteration 4.6 additions

Read [the iteration report](ITERATION-4.6.md) and [contribution schema](CONTRIBUTIONS.md).
Keep the private profile and configuration outside the vault and source control.
Regenerate an unchanged owned profile with `work-profile-update` using the existing
setup instructions; verification rejects a later overlap with the vault.
Optional `projects[].folders` maps existing vault-relative project folders; it
moves no notes and controls no access. Explicit record/page projects take precedence.

For several proposals, the operator can open one independent local terminal:

```powershell
node "$repoPath/dist/index.js" capture-queue PROPOSAL_ID_1 PROPOSAL_ID_2 --config C:/Private/pamyat/work.local.json
```

Replace the placeholders with exact returned ids. Review every full diff and source,
and individually type `approve FINGERPRINT`, `reject FINGERPRINT` or `skip` with the
actual fingerprint. The queue creates receipts only; ask Claude to apply approved ids.
Never ask Claude to run this command or provide terminal confirmation.

## Iteration 5 professional workflows

The plugin now has nine skills, including goals, progress and performance-review.
Rebuild/test and update your owned private profile before a fresh session; keep
local config/profile outside the vault. See [professional setup and interfaces](PROFESSIONAL.md)
and [measurements/examples](ITERATION-5.md). Reports are drafts and do not save/share
by default. Optional category report maps to synthesis (or a configured existing
folder); goal snapshots reuse professional. No new runtime dependencies or services.

## Iteration 5.5 efficiency update

See [lossless context measurements](ITERATION-5.5.md). Professional clients can request
format compact: retain first-page metadata and apply itemDefaults unless overridden.
Full format remains available. Capture replies omit echoed source/diff; review retrieves
a detailed preview and local review always displays the full source/diff. Update the
owned private profile: command templates now live in operator.md, opened by the
operator on demand, rather than the ordinary coding prompt. Never run approval
through the model or treat a compact preview as authorization.
