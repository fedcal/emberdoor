# Started by the stand-in claude.exe, so by the installed app: what the programs that the app starts leave on the
# computer. Runs the commands of the buttons of the Plugins page, an npm global install and a git setting, and
# writes what each one answered in Documents. trial.ps1 looks from outside the package afterwards.
$ErrorActionPreference = 'Continue'
$log = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'store-trial-worker.txt'
function Say([string]$Text) { Add-Content -Path $log -Value $Text -Encoding UTF8 }
try {
  $work = Get-Content 'C:\trial\work.json' -Raw | ConvertFrom-Json
  Set-Location $work.project
  # The control: a new file in AppData, which is expected to stay inside the package.
  Set-Content -Path (Join-Path $env:APPDATA 'store-trial-worker-control.txt') -Value 'x'
  function Run([string]$Program, [string[]]$Given) {
    $said = & $Program @Given 2>&1 | Out-String
    Say "exit $LASTEXITCODE - $(Split-Path $Program -Leaf) $($Given -join ' ')"
    if ($LASTEXITCODE -ne 0) { Say $said.Trim() }
  }
  $claude = $work.claude
  Run $claude @('plugin', 'marketplace', 'add', 'https://github.com/fedcal/emberdoor.git')
  Run $claude @('plugin', 'install', 'emberdoor-core@emberdoor', '--scope', 'user', '--json')
  Run $claude @('plugin', 'install', 'emberdoor-delivery@emberdoor', '--scope', 'user', '--json')
  # Claude Code installs this one turned off: on first, then off.
  Run $claude @('plugin', 'enable', 'emberdoor-delivery@emberdoor', '--scope', 'user', '--json')
  Run $claude @('plugin', 'disable', 'emberdoor-delivery@emberdoor', '--scope', 'user', '--json')
  Run $claude @('plugin', 'marketplace', 'update', 'emberdoor', '--json')
  Run $claude @('plugin', 'update', 'emberdoor-core@emberdoor', '--scope', 'user', '--json')
  Run $claude @('plugin', 'uninstall', 'emberdoor-delivery@emberdoor', '--scope', 'user', '--keep-data', '--json')
  Run 'git.exe' @('config', '--global', 'store.trial', 'yes')
  Say "npm prefix of a program started by the app: $((& npm.cmd prefix -g) -join '')"
  Run 'npm.cmd' @('install', '-g', '--silent', $work.tarball)
  $seen = @(& npm.cmd ls -g --depth=0 2>&1) -join ' '
  Say "npm ls -g from inside lists it: $($seen -like '*store-trial-npm*')"
} catch { Say "the worker stopped: $($_.Exception.Message)" }
Set-Content -Path 'C:\trial\work.done' -Value 'done'
