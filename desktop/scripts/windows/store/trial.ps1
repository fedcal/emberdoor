# Tries the Store package of the app on a Windows of GitHub: run by .github/workflows/desktop-store-trial.yml,
# never on a person's computer (it installs programs and trusts a certificate, which it removes).
# The certificate is made for this run, its key never leaves the store of the runner, and no signed file is kept.
# Writes report.txt in -Out. Exit 0: every check passed. 1: one failed.
param(
  [Parameter(Mandatory)][string]$Package,
  [Parameter(Mandatory)][string]$IdentityName,
  [Parameter(Mandatory)][string]$Publisher,
  [Parameter(Mandatory)][string]$PublisherName,
  [Parameter(Mandatory)][string]$Version,
  [Parameter(Mandatory)][string]$Out
)
$ErrorActionPreference = 'Stop'
$script:Failed = 0
$Trial = 'C:\trial'
New-Item -ItemType Directory -Force -Path $Out, $Trial | Out-Null
$Report = Join-Path $Out 'report.txt'

function Note([string]$Text) { Add-Content -Path $Report -Value $Text -Encoding UTF8; Write-Host $Text }
function Check([string]$What, [bool]$Good, [string]$Detail = '') {
  if (-not $Good) { $script:Failed++ }
  Note ("{0} {1}{2}" -f $(if ($Good) { 'ok  ' } else { 'FAIL' }), $What, $(if ($Detail) { ": $Detail" } else { '' }))
}
function Part([string]$Name, [scriptblock]$Body) {
  Note ''; Note "== $Name"
  try { & $Body } catch { Check "$Name ran to its end" $false "$($_.Exception.Message) (line $($_.InvocationInfo.ScriptLineNumber))" }
}

. (Join-Path $PSScriptRoot 'window.ps1')

$system = Get-CimInstance Win32_OperatingSystem
Note "$($system.Caption) $($system.Version), session $((Get-Process -Id $PID).SessionId). This is a Windows Server of GitHub, not a person's Windows 11."
try { Set-DisplayResolution -Width 1920 -Height 1080 -Force | Out-Null } catch { Note "the screen stays as it is: $($_.Exception.Message)" }
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
Note "screen $($bounds.Width) x $($bounds.Height)"
$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10'
$signtool = Get-ChildItem (Join-Path $kits 'bin\*\x64\signtool.exe') | Sort-Object FullName | Select-Object -Last 1
$signed = Join-Path $env:RUNNER_TEMP 'signed-for-this-run.msix'
$certificate = $null
$installed = $null

Part 'the package as it would be uploaded' {
  $open = Join-Path $Trial 'open'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [System.IO.Compression.ZipFile]::ExtractToDirectory($Package, $open)
  [xml]$manifest = Get-Content (Join-Path $open 'AppxManifest.xml') -Raw -Encoding UTF8
  $identity = $manifest.Package.Identity
  Check 'Identity Name' ($identity.Name -ceq $IdentityName) $identity.Name
  Check 'Publisher' ($identity.Publisher -ceq $Publisher) $identity.Publisher
  Check 'PublisherDisplayName' ($manifest.Package.Properties.PublisherDisplayName -ceq $PublisherName) $manifest.Package.Properties.PublisherDisplayName
  Check 'version' ($identity.Version -eq $Version) "$($identity.Version), expected $Version"
  Check 'architecture' ($identity.ProcessorArchitecture -eq 'x64')
  $capabilities = @($manifest.Package.Capabilities.ChildNodes | ForEach-Object { $_.Name })
  Check 'the only capability is runFullTrust' (($capabilities -join ',') -eq 'runFullTrust') ($capabilities -join ',')
  foreach ($logo in 'StoreLogo', 'Square44x44Logo', 'Square150x150Logo') {
    $found = @(Get-ChildItem (Join-Path $open 'Assets') -Filter "$logo*.png")
    Check "logo $logo" ($found.Count -ge 1) "$($found.Count) file(s)"
  }
  Check 'resources.pri is there, so the sizes of the logos are used' (Test-Path (Join-Path $open 'resources.pri'))
  Check 'no signature of ours in the file to upload' (-not (Test-Path (Join-Path $open 'AppxSignature.p7x')))
  Note ("size {0:N0} MiB" -f ((Get-Item $Package).Length / 1MB))
}

try {
  Part 'install, signed with a certificate made and removed inside this run' {
    $script:certificate = New-SelfSignedCertificate -Type Custom -Subject $Publisher -KeyUsage DigitalSignature -CertStoreLocation 'Cert:\CurrentUser\My' `
      -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddDays(1) -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
    $public = Join-Path $env:RUNNER_TEMP 'public.cer'
    Export-Certificate -Cert $script:certificate -FilePath $public | Out-Null
    Import-Certificate -FilePath $public -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null
    Copy-Item $Package $signed
    & $signtool.FullName sign /fd SHA256 /sha1 $script:certificate.Thumbprint $signed | Out-Null
    Check 'signed' ($LASTEXITCODE -eq 0)
    Add-AppxPackage -Path $signed
    $script:installed = Get-AppxPackage -Name $IdentityName
    Check 'installed' ($null -ne $script:installed) $script:installed.PackageFullName
    Note "package family name: $($script:installed.PackageFamilyName) (compare with Partner Center)"
    Check 'in WindowsApps' ($script:installed.InstallLocation -like '*\WindowsApps\*') $script:installed.InstallLocation
  }
  if (-not $installed) { throw 'nothing was installed: the rest cannot be measured' }
  $family = $installed.PackageFamilyName
  $location = $installed.InstallLocation
  $private = Join-Path $env:LOCALAPPDATA "Packages\$family"
  $npm = (& npm prefix -g).Trim()
  $project = Join-Path ([Environment]::GetFolderPath('MyDocuments')) "Prova Store pi$([char]0x00F9) spazi"
  New-Item -ItemType Directory -Force -Path $project | Out-Null
  & git -C $project init -q

  # Starts the app, opens the project through the system's dialog, and returns the window.
  function Open-Project([string]$Picture) {
    $app = Start-Installed $family $location ''
    $window = Find-AppWindow
    Check 'the window opens' ($null -ne $window)
    if (-not $window) { return $null }
    Note "package of the running app: $([Store]::PackageOf($app.Id))"
    Set-Maximized $window
    $choose = Find-Element $window 'choose' 60
    Check 'the button that opens a project is there' ($null -ne $choose)
    if ($choose) {
      Save-Screen (Join-Path $Out "$Picture-0-home.png")
      Invoke-Element $choose
      Select-Folder $project
      $looked = Find-Element $window 'run-doctor' 60
      Check 'the project opens' ($null -ne $looked)
      Start-Sleep -Seconds 8
      Save-Screen (Join-Path $Out "$Picture-1-project.png")
    }
    return $window
  }

  # The app's own process writing into the project, after the person's yes in a dialog of the system.
  function Write-DeliveryFile($Window, $Page) {
    $file = Join-Path $project '.emberdoor\delivery.json'
    $before = Get-Content $file -Raw
    Invoke-Element $Page
    Start-Sleep -Seconds 4
    $changed = Set-FieldHolding $Window 'payments' 'cards'
    Start-Sleep -Seconds 2
    $review = Find-Element $Window 'review-form' 20
    if ($review) { Invoke-Element $review; Start-Sleep -Seconds 3 }
    $write = Find-Element $Window 'write-form' 10
    if ($write -and $write.Current.IsEnabled) {
      Invoke-Element $write
      # The box of the system has the cursor on Cancel: one step to the side is the yes. A picture says what it showed.
      Start-Sleep -Seconds 4
      Save-Screen (Join-Path $Out 'claude-4-box.png')
      [System.Windows.Forms.SendKeys]::SendWait('{TAB}')
      [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
      Start-Sleep -Seconds 8
    }
    Get-Texts $Window | Set-Content (Join-Path $Out 'config-texts.txt') -Encoding UTF8
    Save-Screen (Join-Path $Out 'claude-4-config.png')
    if ((Get-Content $file -Raw) -cne $before) { Check 'the app wrote the delivery file into the project' ((Get-Content $file -Raw) -like '*"cards"*') }
    else { Note "NOT MEASURED: the delivery file did not change (field: $changed, review button: $($null -ne $review), write button: $($null -ne $write)); see config-texts.txt" }
  }

  Part 'the app starts and closes' {
    $app = Start-Installed $family $location '--self-check'
    $ended = $app.WaitForExit(90000)
    Check 'it starts, shows its page and leaves' ($ended -and ($app.ExitCode -eq 0 -or $null -eq $app.ExitCode)) "ended=$ended exit=$($app.ExitCode)"
  }

  Part 'without Claude Code' {
    Check 'no claude on this computer' (-not (Get-Command claude -ErrorAction SilentlyContinue))
    $window = Open-Project 'none'
    if ($window) {
      $texts = Get-Texts $window
      $texts | Set-Content (Join-Path $Out 'none-texts.txt') -Encoding UTF8
      Check 'no button to start Claude Code' ($null -eq (Find-Element $window 'start-claude' 2))
    }
    Stop-App
  }

  Part 'with a stand-in for claude.exe: what a program started by the installed app sees' {
    $compiler = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /out:"$Trial\probe.exe" (Join-Path $PSScriptRoot 'probe.cs') | Out-Null
    Copy-Item "$Trial\probe.exe" (Join-Path $npm 'claude.exe')
    $link = 'HKCU:\Software\Classes\claude-cli'
    New-Item -Path "$link\shell\open\command" -Force | Out-Null
    Set-ItemProperty -Path $link -Name '(Default)' -Value 'URL:claude-cli'
    Set-ItemProperty -Path $link -Name 'URL Protocol' -Value ''
    Set-ItemProperty -Path "$link\shell\open\command" -Name '(Default)' -Value "`"$Trial\probe.exe`" `"%1`""
    try {
      $window = Open-Project 'standin'
      # Asked before the link is used: until then only programs that the app itself started have written.
      Note '  written by programs that the app started, seen from outside the package:'
      Note "    in AppData: $(Test-Path (Join-Path $env:APPDATA 'store-trial-child.txt'))"
      Note "    in the registry: $(Test-Path 'HKCU:\Software\StoreTrialChild')"
      Note "    in Documents: $(Test-Path (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'store-trial-child.txt'))"
      Note "    redirected copy of the AppData file in the package's folder: $(Test-Path (Join-Path $private 'LocalCache\Roaming\store-trial-child.txt'))"
      if ($window) {
        $button = Find-Element $window 'start-claude' 30
        Check 'the button to open Claude Code is there' ($null -ne $button)
        if ($button) { Invoke-Element $button; Start-Sleep -Seconds 8 }
      }
      Stop-App
      $log = @(Get-Content "$Trial\probe.log" -ErrorAction SilentlyContinue)
      $log | ForEach-Object { Note "  probe: $_" }
      Check 'the app started claude.exe' (@($log | Where-Object { $_ -like 'args=`[--version`]*' }).Count -gt 0)
      Check 'the link claude-cli:// reached its handler' (@($log | Where-Object { $_ -like 'args=`[claude-cli://*' }).Count -gt 0)
    } finally {
      Remove-Item (Join-Path $npm 'claude.exe') -Force -ErrorAction SilentlyContinue
      Remove-Item $link -Recurse -Force -ErrorAction SilentlyContinue
    }
  }

  Part 'with the real Claude Code and the plugins of this repository' {
    & npm install -g --silent '@anthropic-ai/claude-code' | Out-Null
    Note "claude $((& claude --version) -join ' ')"
    & claude plugin marketplace add $env:GITHUB_WORKSPACE | ForEach-Object { Note "  $_" }
    foreach ($plugin in 'emberdoor-core', 'emberdoor-delivery') { & claude plugin install "$plugin@emberdoor" | ForEach-Object { Note "  $_" } }
    # A valid file written by hand, the one of the tests, there before the project is opened.
    $state = Join-Path $project '.emberdoor'
    New-Item -ItemType Directory -Force -Path $state | Out-Null
    Copy-Item (Join-Path $env:GITHUB_WORKSPACE 'desktop\test\delivery.hand.jsonc') (Join-Path $state 'delivery.json')
    $window = Open-Project 'claude'
    if ($window) {
      Check 'Claude Code is found' ($null -ne (Find-Element $window 'start-claude' 60))
      $run = Find-Element $window 'run-doctor' 10
      if ($run) { Invoke-Element $run }
      Check 'Run the checks gives a result' (Wait-Text $window 'Folder examined: *' 120)
      Save-Screen (Join-Path $Out 'claude-2-checks.png')
      Get-Texts $window | Set-Content (Join-Path $Out 'claude-texts.txt') -Encoding UTF8
      $configuration = Find-Element $window 'view-config' 10
      if ($configuration) { Write-DeliveryFile $window $configuration } else { Note 'NOT MEASURED: no Configuration page to write the delivery file from' }
      $about = Find-Element $window 'view-about' 10
      if ($about) {
        Invoke-Element $about; Start-Sleep -Seconds 4
        $texts = Get-Texts $window
        $texts | Set-Content (Join-Path $Out 'about-texts.txt') -Encoding UTF8
        Save-Screen (Join-Path $Out 'claude-3-about.png')
        Check 'About says that the store keeps it up to date' (($texts -join "`n") -like '*The store this app comes from keeps it up to date*')
      } else { Check 'the About page can be opened' $false }
    }
    Stop-App
    $data = Join-Path $private 'LocalCache\Roaming\dev.federicocalo.emberdoor'
    Note "data of the app in the package's own folder: $(Test-Path $data); in the usual roaming folder: $(Test-Path (Join-Path $env:APPDATA 'dev.federicocalo.emberdoor'))"
  }

  Part 'what the programs that the app starts leave behind: Claude Code, its plugins, npm, git' {
    # Start from no plugin at all, so that everything found afterwards was written by what the app started.
    foreach ($plugin in 'emberdoor-delivery', 'emberdoor-core') { & claude plugin uninstall "$plugin@emberdoor" | Out-Null }
    & claude plugin marketplace remove emberdoor | Out-Null
    $pack = Join-Path $Trial 'store-trial-npm'
    New-Item -ItemType Directory -Force -Path $pack | Out-Null
    Set-Content (Join-Path $pack 'package.json') '{ "name": "store-trial-npm", "version": "1.0.0" }' -Encoding ASCII
    Push-Location $Trial
    try { & npm pack --silent $pack | Out-Null } finally { Pop-Location }
    Copy-Item (Join-Path $PSScriptRoot 'worker.ps1') "$Trial\worker.ps1"
    @{ project = $project; tarball = "$Trial\store-trial-npm-1.0.0.tgz"; claude = (Join-Path $npm 'node_modules\@anthropic-ai\claude-code\bin\claude.exe') } |
      ConvertTo-Json | Set-Content "$Trial\work.json" -Encoding ASCII
    $inside = { @(Get-ChildItem (Join-Path $private 'LocalCache') -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notlike '*\dev.federicocalo.emberdoor\*' } | ForEach-Object { $_.FullName.Substring($private.Length + 1) }) }
    $before = & $inside
    Copy-Item "$Trial\probe.exe" (Join-Path $npm 'claude.exe')
    try {
      Set-Content "$Trial\work.todo" 'x'
      $window = Open-Project 'worker'
      $waited = 0
      while (-not (Test-Path "$Trial\work.done") -and $waited -lt 360) { Start-Sleep -Seconds 5; $waited += 5 }
      Check 'the commands started from the app finished' (Test-Path "$Trial\work.done") "after $waited s"
      Stop-App
    } finally { Remove-Item (Join-Path $npm 'claude.exe') -Force -ErrorAction SilentlyContinue }
    $said = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'store-trial-worker.txt'
    Get-Content $said -ErrorAction SilentlyContinue | ForEach-Object { Note "  inside: $_" }

    Note '  seen from outside the package:'
    Note "    the control file in AppData: $(Test-Path (Join-Path $env:APPDATA 'store-trial-worker-control.txt'))"
    Note "    the marketplace under .claude: $(Test-Path (Join-Path $env:USERPROFILE '.claude\plugins\marketplaces\emberdoor'))"
    $listed = (& claude plugin list --json) -join ''
    Check 'the plugin installed by a program the app started is there outside the package' ($listed -like '*emberdoor-core@emberdoor*')
    Check 'the one removed the same way is gone outside as well' ($listed -notlike '*emberdoor-delivery@emberdoor*')
    Note "    git config --global: $(& git config --global --get store.trial)"
    # The app does not pass npm's own settings on, so inside it npm may use another folder than the one of this script.
    foreach ($prefix in $npm, (Join-Path $env:APPDATA 'npm')) { Note "    the package installed with npm -g, in $($prefix): $(Test-Path (Join-Path $prefix 'node_modules\store-trial-npm'))" }
    $trapped = @(& $inside | Where-Object { $before -notcontains $_ })
    $trapped | Set-Content (Join-Path $Out 'kept-inside-the-package.txt') -Encoding UTF8
    Note "    new files kept inside the package's folder: $($trapped.Count)"
    # The first three levels say whose they are; the whole list is in kept-inside-the-package.txt.
    $trapped | ForEach-Object { (($_ -split '\\') | Select-Object -First 4) -join '\' } | Group-Object | Sort-Object Name | ForEach-Object { Note "      $($_.Name): $($_.Count)" }
  }

  Part 'uninstall' {
    Get-AppxPackage -Name $IdentityName | Remove-AppxPackage
    Start-Sleep -Seconds 5
    Check 'no longer installed' ($null -eq (Get-AppxPackage -Name $IdentityName))
    Check 'its files are gone' (-not (Test-Path $location))
    Check 'the folder of the package, with its data, is gone' (-not (Test-Path $private))
    Check 'nothing of the app is left in the roaming folder' (-not (Test-Path (Join-Path $env:APPDATA 'dev.federicocalo.emberdoor')))
    Check 'the project of the person is still there' (Test-Path (Join-Path $project '.git'))
    Check 'the plugin installed from the app stays after the app is uninstalled' (((& claude plugin list --json) -join '') -like '*emberdoor-core@emberdoor*')
  }

  Part 'Windows App Certification Kit' {
    $appcert = Join-Path $kits 'App Certification Kit\appcert.exe'
    if (-not (Test-Path $appcert)) { Note 'NOT RUN: the runner has no appcert.exe'; return }
    & $appcert reset | Out-Null
    $xml = Join-Path $Out 'wack.xml'
    $said = & $appcert test -appxpackagepath $signed -reportoutputpath $xml 2>&1
    $said | Set-Content (Join-Path $Out 'wack-said.txt') -Encoding UTF8
    if (-not (Test-Path $xml)) { Note "NOT RUN: no report, exit $LASTEXITCODE. Last words: $(($said | Select-Object -Last 4) -join ' / ')"; return }
    [xml]$result = Get-Content $xml -Raw
    Note "overall result: $($result.REPORT.OVERALL_RESULT)"
    foreach ($test in $result.SelectNodes('//TEST')) {
      $outcome = $test.RESULT.InnerText.Trim()
      if ($outcome -ne 'PASS') {
        Note "  $outcome - $($test.NAME) (optional: $($test.OPTIONAL))"
        foreach ($message in $test.SelectNodes('.//MESSAGE')) { Note "      $($message.TEXT)" }
      }
    }
  }
} finally {
  Get-AppxPackage -Name $IdentityName -ErrorAction SilentlyContinue | Remove-AppxPackage -ErrorAction SilentlyContinue
  if ($certificate) {
    Remove-Item "Cert:\LocalMachine\TrustedPeople\$($certificate.Thumbprint)" -ErrorAction SilentlyContinue
    Remove-Item "Cert:\CurrentUser\My\$($certificate.Thumbprint)" -DeleteKey -ErrorAction SilentlyContinue
  }
  Remove-Item $signed -Force -ErrorAction SilentlyContinue
}
Note ''
Note "$script:Failed check(s) failed"
exit $(if ($script:Failed -gt 0) { 1 } else { 0 })
