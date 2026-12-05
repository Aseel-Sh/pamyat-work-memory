# Explicit work-only activation. Invoke from the intended work repository.
param([string]$Prompt)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$profileRoot = $PSScriptRoot
$profileManifest = Get-Content -LiteralPath (Join-Path $profileRoot 'pamyat-profile.json') -Raw | ConvertFrom-Json
& $profileManifest.node (Join-Path $profileManifest.checkout 'dist/work-profile.js') verify --profile $profileRoot
if ($LASTEXITCODE -ne 0) { throw 'Profile verification failed. No Claude session started.' }
$claudeCommand = Get-Command claude -ErrorAction Stop
$claudeHelp = (& $claudeCommand.Source --help | Out-String)
if ($LASTEXITCODE -ne 0) { throw 'Cannot check Claude CLI support.' }
foreach ($requiredFlag in @('--plugin-dir', '--strict-mcp-config', '--mcp-config', '--append-system-prompt-file')) {
    if (-not $claudeHelp.Contains($requiredFlag)) { throw "Claude CLI lacks required support: $requiredFlag. Use an approved compatible version." }
}
$savedEnvironment = @{}
foreach ($variable in @('PAMYAT_VAULT', 'PAMYAT_CONFIG', 'CLAUDE_CODE_DISABLE_AUTO_MEMORY')) {
    $savedEnvironment[$variable] = [Environment]::GetEnvironmentVariable($variable, 'Process')
}
try {
    # Explicit --config must not be redirected by an inherited vault override.
    [Environment]::SetEnvironmentVariable('PAMYAT_VAULT', $null, 'Process')
    [Environment]::SetEnvironmentVariable('PAMYAT_CONFIG', $null, 'Process')
    [Environment]::SetEnvironmentVariable('CLAUDE_CODE_DISABLE_AUTO_MEMORY', '1', 'Process')
    $launchArgs = @('--plugin-dir', (Join-Path $profileRoot 'plugin'),
        '--strict-mcp-config', '--mcp-config', (Join-Path $profileRoot 'mcp.json'),
        '--append-system-prompt-file', (Join-Path $profileRoot 'session.md'))
    if ($Prompt) { $launchArgs += @('--', $Prompt) }
    Write-Host 'Starting a fresh Pamyat WORK session in the current repository. Check /mcp before recalling work data.'
    & $claudeCommand.Source @launchArgs
    $sessionExitCode = $LASTEXITCODE
} finally {
    foreach ($variable in $savedEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($variable, $savedEnvironment[$variable], 'Process')
    }
}
if ($sessionExitCode -ne 0) { throw "Claude session exited with code $sessionExitCode." }
