# Pamyat MVP on Windows

Use PowerShell with Git, Node.js 22 or newer, and an approved Claude Code account. Install Claude Code through your device's approved channel. On Windows with WinGet, the package is `Anthropic.ClaudeCode`. Reopen PowerShell after installing prerequisites. [Claude Code Windows setup](https://code.claude.com/docs/en/setup#install-on-native-windows)

## 1. Clone and build

```powershell
git --version
node --version
claude --version
$pamyatHome = Join-Path $env:LOCALAPPDATA 'Pamyat'
$repo = Join-Path $pamyatHome 'source'
New-Item -ItemType Directory -Path $pamyatHome -Force | Out-Null
git clone --single-branch --branch codex/pamyat-mvp https://github.com/Aseel-Sh/pamyat-work-memory.git $repo
if ($LASTEXITCODE -ne 0) { throw 'Clone failed. Use a new source directory or update your existing MVP checkout.' }
Set-Location -LiteralPath $repo
npm.cmd ci --ignore-scripts
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed.' }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
$node = Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1 -ExpandProperty Source
$entry = Join-Path $repo 'dist\index.js'
```

## 2. Point Pamyat at your existing Obsidian vault

Use the folder already open as a vault in Obsidian. The following block writes a private JSON file outside the checkout and vault. It leaves the vault read-only, with no scaffolding, file moves, or document changes. Skip `pamyat init` for an existing vault.

```powershell
$vault = (Resolve-Path -LiteralPath (Read-Host 'Full path to the existing Obsidian vault') -ErrorAction Stop).Path
if (-not (Test-Path -LiteralPath $vault -PathType Container)) { throw 'Choose the vault folder.' }
$configPath = Join-Path $pamyatHome 'work.local.json'
if (Test-Path -LiteralPath $configPath) { throw 'A private config already exists. Edit it separately.' }
$config = @{
    vaultPath = $vault
    readOnly = $true
    capture = @{ mode = 'direct' }
    excludeFolders = @()
    retrieval = @{ maxResults = 4; maxPassagesPerNote = 1; maxExcerptChars = 800; maxContextChars = 6500 }
}
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 12))
notepad $configPath
```

Before connecting, set `excludeFolders` to the vault-relative subtrees to withhold from Claude, using forward slashes, such as `["Personal", "Archive/Restricted"]`. Save the config and close the editor. Use a vault whose accessible material is approved for the configured Claude service. You can leave `projects` unset to search across the accessible vault. Use [the fictional config](../config/work.example.json) as a reference for project ids, aliases, folder mappings, and dependencies. Set `workSession.conventions` and `workSession.templates` to existing vault-relative Markdown notes if you already have style or template documentation.

## 3. Connect Claude Code

Register from the engineering checkout where you use Claude, with local scope. Repeat the registration for other eligible checkouts, or use user scope to make this vault available across all your Claude projects. The explicit vault argument pins the server to the chosen location. [Claude Code MCP scopes and stdio](https://code.claude.com/docs/en/mcp#mcp-installation-scopes)

```powershell
$project = (Resolve-Path -LiteralPath (Read-Host 'Engineering checkout to use with Claude Code') -ErrorAction Stop).Path
Set-Location -LiteralPath $project
claude mcp add --transport stdio --scope local pamyat -- $node $entry serve --config $configPath --vault $vault
if ($LASTEXITCODE -ne 0) { throw 'MCP registration failed. Check for an existing pamyat entry.' }
claude mcp get pamyat
claude mcp list

$claudeHome = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $env:USERPROFILE '.claude' }
$rulesDir = Join-Path $claudeHome 'rules'
New-Item -ItemType Directory -Path $rulesDir -Force | Out-Null
$rulePath = Join-Path $rulesDir 'pamyat.md'
if (-not (Test-Path -LiteralPath $rulePath)) {
    Copy-Item -LiteralPath (Join-Path $repo 'integrations\claude\pamyat.md') -Destination $rulePath
}
```

If an entry named `pamyat` already exists, inspect its scope with `claude mcp get pamyat` before removing it with `claude mcp remove --scope local pamyat` from the relevant checkout. Use the scope where the existing entry was registered. Re-register if the executable, Pamyat checkout, config or vault path changes. Restart Claude after editing the config.

The copied rule applies when `pamyat` is connected. If you already installed the rule, compare and update the existing `pamyat.md` using [the current version](../integrations/claude/pamyat.md). Keep general engineering preferences in the existing `CLAUDE.md` or their own rule file. [Claude Code rules and memory](https://code.claude.com/docs/en/memory#organize-rules-with-clauderules)

## 4. Verify read-only access, then enable writes when ready

Start `claude` from the engineering checkout and complete its normal sign-in if prompted. In `/mcp`, confirm `pamyat` is connected. In `/memory`, confirm the Pamyat rule is loaded. Ask about one harmless note you expect to be available. If you configured an excluded folder, verify its notes stay out of Pamyat search. The read-only profile exposes `search`, `read` and `projects`.

When you want Pamyat to maintain your notes, back up the vault, change `"readOnly": true` to `"readOnly": false` in the private JSON, and start a fresh session. Keep `capture.mode` set to `direct`. This adds `capture` and permits targeted file changes. Pamyat may create private `.pamyat` bookkeeping under the existing vault on the first write. The rest of the folder structure stays as configured in Obsidian.

To skip Claude Code’s separate tool permission prompts, merge these **exact** entries into `permissions.allow` in `$env:USERPROFILE\.claude\settings.json` for user scope, or `.claude\settings.local.json` for local scope. Preserve existing settings. With a read-only config, omit the `capture` entry. Claude asks in chat before unsolicited changes or removals in an existing note, unless its active session has permission for that scope. The server trusts any client allowed to call `capture`. [Claude Code permission rules](https://code.claude.com/docs/en/permissions#permission-rule-syntax)

```json
{
  "permissions": {
    "allow": [
      "mcp__pamyat__search",
      "mcp__pamyat__read",
      "mcp__pamyat__projects",
      "mcp__pamyat__capture"
    ]
  }
}
```

## 5. Run a live acceptance check with fictional notes

For a disposable copy, run the following from the same PowerShell before registering it in a separate test checkout. Choose the generated `$vault` and `$configPath` for that registration instead of the existing vault's paths.

```powershell
$trial = Join-Path $pamyatHome ('fictional-' + [guid]::NewGuid().ToString('N'))
$vault = Join-Path $trial 'Fictional Vault'
New-Item -ItemType Directory -Path $vault -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $repo 'examples\fictional-vault\Work') -Destination $vault -Recurse
$configPath = Join-Path $trial 'pamyat.local.json'
$example = Get-Content -LiteralPath (Join-Path $repo 'config\work.example.json') -Raw | ConvertFrom-Json
$config = @{ vaultPath = $vault; readOnly = $false; capture = @{ mode = 'direct' }; projects = $example.projects }
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 12))
```

1. Start `claude` in a fictional engineering repository. Check `/mcp` for `pamyat` and `/memory` for the Pamyat rule.
2. Ask, “What does the Aurora Lantern vault say about gateway communication?” Check that Claude reads a few relevant passages and distinguishes vault history from any code you provide. Then ask a simple unrelated question and check that it skips recall.
3. Introduce a durable fictional design finding that warrants a new note. Check that Claude saves it once and that the note renders sensibly in Obsidian. Start a fresh session and ask about the finding without naming the note.
4. Give Claude a fictional code change that contradicts the gateway note. Check that it identifies the stale claim and cites code or test evidence. Let it propose a correction without asking it to save, and check that it asks first. Say, “You may correct and remove outdated text in this vault for the rest of this session.” Give it two documented changes, including one obsolete paragraph to remove. Check that it updates the claims in place without asking again and preserves unrelated Markdown. Pause Pamyat updates and verify writes stop. Start another session and confirm that the prior permission expired.

## Targeted corrections and removals

`capture` uses a single exact vault-relative Markdown path and a current revision for changes to existing notes. Choose `replace_section` to replace the text beneath an explicit level 2–6 heading. Supply its complete ancestry in `target.headings`. Choose `replace_text` to replace a unique excerpt of complete lines in the note body, including in a note without headings. Copy those lines into `target.text`. Submit `content: ""` to remove them. For a stale write or an ambiguous excerpt, reread the note and source and select the current text before retrying.

Targeted edits leave frontmatter and unrelated Markdown intact. A line edit inside an older marked native capture retires its old evidence label. New direct captures have no embedded bookkeeping. Cite the current source in the revised prose. The original text and provenance remain available in local capture history. Original source notes keep their append-only protection. The API removes note content while retaining the Markdown file.

If a write reports a bookkeeping interruption, inspect the note before retrying and use the [local recovery procedure](CAPTURE.md). To inspect the pre-edit note, run `node $entry capture-history <id> --config $configPath --vault $vault --before`, with the id from the capture result. In a read-only setup, the `capture` tool is absent. To disconnect Pamyat, remove its MCP registration at the scope you used, then remove the added rule and allowlist entries. Your Markdown notes remain in the vault.

## Knowledge maintenance and focused audits

Ask “Audit Aurora gateway notes for stale claims and missing connections.” Claude uses scoped search and read, reports the evidence and proposes corrections. The rule adapts Karpathy’s practice of synthesizing answers into maintained pages and checking those pages against their sources. [Andrej Karpathy’s LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)

Use the [six fictional knowledge scenarios](MVP-KNOWLEDGE-SCENARIOS.md) to evaluate the installed rule in a live session.

## Update the installed MVP

Close sessions using this checkout. From the existing source directory, check `git status --short --branch`, confirm the branch is `codex/pamyat-mvp`, then run `git pull --ff-only`. Resolve local changes separately if Git cannot fast-forward. Run `npm.cmd ci --ignore-scripts` when the lockfile changed or dependencies are missing, then `npm.cmd run build`. Check each command succeeded. The MCP registration can be reused when its paths are unchanged.

Compare the installed rule with `integrations\claude\pamyat.md` and merge local instructions. For an uncustomized rule, copy the current version over the installed copy. Open a fresh session. Keep the existing private JSON, registry and exclusions; the setup example is for first installation only. Direct capture writes new Markdown as supplied and retains transaction history under `.pamyat/capture`. Updating the software does not migrate old notes.

## Use the intended vault in Claude Desktop

For daily work, use a local **Code** session. Give each registration a distinct name, such as `pamyat-work` and `pamyat-fiction`, and its own explicit config and vault arguments. In step 3 substitute the chosen name wherever `pamyat` appears, including tool allowlist entries. Use a private local registration in the intended engineering checkout. For an isolated trial, disconnect or disable the work server in the trial session, or make it read-only and confirm its capture tool is absent. For a trial requiring isolation from work *reads*, the work server must be disconnected. Open a fresh session and inspect the connected servers before the trial.

Ask the named server for `projects` with `{"connection":true}`. Check the canonical vault path and writable flag against the intended target. Stop on a mismatch. Test with a unique fictional marker in the trial vault before enabling writes. This identity is available without reading a note. A tool allowlist grants access to a server name and cannot verify the vault behind it.

Claude Code documents local, project and user scope precedence. The Desktop Code tab can also load servers from Desktop chat configuration, which the standalone CLI does not load. Session folders and worktrees can differ. Pamyat sees only the arguments of the launched server. The reported same-name mismatch has not been independently reproduced or attributed to a particular Desktop version. Check the Code tab's actual session path, registrations, client version and active server identity when investigating. [Claude Code MCP scope rules](https://code.claude.com/docs/en/mcp#scope-hierarchy-and-precedence) · [Desktop shared configuration](https://code.claude.com/docs/en/desktop#shared-configuration)

## Restore on another Windows laptop

Keep the OneDrive vault in place. Use organization-approved private storage for a backup of the work JSON and customized rule. Project identifiers, aliases, folder mappings, relationships, exclusions, templates and relative note paths can travel with the vault. The JSON may disclose workplace details. Keep it outside both the public checkout and the searchable vault. Do not copy account credentials or an entire Claude profile.

On the new laptop, let the existing vault and its private bookkeeping finish syncing. Install approved Node and Claude Code, clone and build the MVP as in step 1, then restore a **local copy** of the private JSON. Change `vaultPath` to the local OneDrive folder and start read-only. A relative `vaultPath` resolves from the config file's directory. Recreate the registration with this laptop's node executable, built entry point, config path, vault path and project scope. Restore the rule to this installation's rules directory. Check active identity, exclusions, project lookup and a known harmless note before enabling writes. Finish writes and let sync settle before switching machines. The local writer lock does not coordinate two disconnected OneDrive replicas.

For new projects, first search the documented name as text. If repeated work needs a scope, add one entry with `id`, `name` and its vault-relative `folders` to the private registry. Add aliases already in use. A folder mapping covers new notes beneath it. Register each evidenced directed relationship once; use `includeRelated` with `includeConsumers` to traverse incoming edges as well. Verify the edge type and direction in the result. Folder proximity alone does not establish a dependency. Restart the server after editing the config.

See the [acceptance findings, measurements and live checklist](MVP-ACCEPTANCE.md).
