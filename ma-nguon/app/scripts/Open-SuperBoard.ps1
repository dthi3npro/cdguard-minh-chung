$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$toolRoot = Join-Path (Split-Path -Parent $projectRoot) 'tools\super-board'
$ghFile = Get-ChildItem -LiteralPath (Join-Path $toolRoot 'github-cli-2.103.2') -Filter gh.exe -Recurse | Select-Object -First 1
if (-not $ghFile -or -not (Test-Path -LiteralPath (Join-Path $toolRoot 'jq.exe'))) {
    throw 'Missing portable GitHub CLI or jq. See docs/SUPER_BOARD_SETUP_20261026.md.'
}
$env:PATH = $ghFile.DirectoryName + ';' + $toolRoot + ';C:\Program Files\Git\bin;' + $env:PATH
Set-Location -LiteralPath $projectRoot
Write-Host 'super-board 3.1.2 - local installation, automation has NOT started.'
& $ghFile.FullName --version
& (Join-Path $toolRoot 'jq.exe') --version
& $ghFile.FullName auth status
Write-Host ''
Write-Host 'If not signed in: gh auth login --web --git-protocol https'
Write-Host 'Then open a new Codex/Claude session in this project.'
Write-Host 'Required setup: GitHub Project, testing-strategy skill, and human-only merges.'
Write-Host 'No commit, push, merge, or deployment is performed by this script.'
