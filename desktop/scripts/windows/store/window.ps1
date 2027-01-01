# Used by trial.ps1: starts the installed app as the Start menu does, and uses its window through UI Automation,
# which is what a screen reader uses. The app refuses a debugger, so there is no other way into the finished one.

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Store {
  [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IApplicationActivationManager {
    [PreserveSig] int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, int options, out uint pid);
  }
  [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] class Manager {}
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetPackageFullName(IntPtr process, ref int length, StringBuilder name);
  public static int Activate(string id, string args, out uint pid) {
    return ((IApplicationActivationManager)new Manager()).ActivateApplication(id, args, 0, out pid);
  }
  public static string PackageOf(int pid) {
    var handle = OpenProcess(0x1000, false, pid);
    if (handle == IntPtr.Zero) return "unreadable";
    int length = 1024; var name = new StringBuilder(length);
    var code = GetPackageFullName(handle, ref length, name);
    CloseHandle(handle);
    return code == 0 ? name.ToString() : "none";
  }
}
'@

$script:Automation = [System.Windows.Automation.AutomationElement]

# The main window of the app: the first top-level window of a process of the package.
function Find-AppWindow([int]$Seconds = 60) {
  $until = (Get-Date).AddSeconds($Seconds)
  do {
    foreach ($process in Get-Process -Name 'Emberdoor' -ErrorAction SilentlyContinue) {
      if ($process.MainWindowHandle -ne 0) { return $script:Automation::FromHandle($process.MainWindowHandle) }
    }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $until)
  return $null
}

function Find-Element($Root, [string]$Id, [int]$Seconds = 30) {
  $wanted = New-Object System.Windows.Automation.PropertyCondition($script:Automation::AutomationIdProperty, $Id)
  $until = (Get-Date).AddSeconds($Seconds)
  do {
    $found = $Root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $wanted)
    if ($found) { return $found }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $until)
  return $null
}

function Invoke-Element($Element) {
  $pattern = $null
  if ($Element.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$pattern)) { $pattern.Invoke(); return }
  $Element.SetFocus()
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
}

function Get-Texts($Root) {
  $all = $Root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
  $names = foreach ($one in $all) { $name = $one.Current.Name; if ($name) { $name } }
  return @($names)
}

# A page says some things in plain text, which has no id to be found by.
function Wait-Text($Root, [string]$Like, [int]$Seconds) {
  $until = (Get-Date).AddSeconds($Seconds)
  do {
    if (@(Get-Texts $Root | Where-Object { $_ -like $Like }).Count -gt 0) { return $true }
    Start-Sleep -Seconds 2
  } while ((Get-Date) -lt $until)
  return $false
}

# A button of a box of the system over the window, by what it says: the page has buttons of its own, outside it.
function Find-DialogButton($Root, [string]$Match, [int]$Seconds) {
  $window = New-Object System.Windows.Automation.PropertyCondition($script:Automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Window)
  $button = New-Object System.Windows.Automation.PropertyCondition($script:Automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
  $until = (Get-Date).AddSeconds($Seconds)
  do {
    foreach ($box in $Root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $window)) {
      foreach ($one in $box.FindAll([System.Windows.Automation.TreeScope]::Descendants, $button)) { if ($one.Current.Name -match $Match) { return $one } }
    }
    Start-Sleep -Milliseconds 500
  } while ((Get-Date) -lt $until)
  return $null
}

# The first field of a form whose text is $Now gets $Then.
function Set-FieldHolding($Root, [string]$Now, [string]$Then) {
  $edit = New-Object System.Windows.Automation.PropertyCondition($script:Automation::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
  foreach ($one in $Root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $edit)) {
    $pattern = $null
    if ($one.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$pattern) -and $pattern.Current.Value -ceq $Now) {
      $pattern.SetValue($Then)
      return $true
    }
  }
  return $false
}

function Save-Screen([string]$File) {
  $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $picture = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  $drawing = [System.Drawing.Graphics]::FromImage($picture)
  try { $drawing.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size); $picture.Save($File) }
  finally { $drawing.Dispose(); $picture.Dispose() }
}

function Set-Maximized($Window) {
  $pattern = $null
  if ($Window.TryGetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern, [ref]$pattern)) {
    $pattern.SetWindowVisualState([System.Windows.Automation.WindowVisualState]::Maximized)
  }
}

# The system's own folder dialog: the path is typed where the dialog puts the cursor.
function Select-Folder([string]$Path) {
  Start-Sleep -Seconds 4
  $escaped = [regex]::Replace($Path, '[+^%~(){}\[\]]', '{$0}')
  [System.Windows.Forms.SendKeys]::SendWait($escaped)
  Start-Sleep -Seconds 1
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Start-Sleep -Seconds 2
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
}

function Start-Installed([string]$Family, [string]$Location, [string]$Arguments) {
  $processId = [uint32]0
  try { $code = [Store]::Activate("$Family!App", $Arguments, [ref]$processId) } catch { $code = -1; Note "activation threw: $($_.Exception.Message)" }
  if ($code -eq 0) { Note "started by activation, as from the Start menu (pid $processId)"; return [System.Diagnostics.Process]::GetProcessById([int]$processId) }
  Note ('activation refused, code 0x{0:X8}: started by its path in WindowsApps instead' -f $code)
  $start = @{ FilePath = (Join-Path $Location 'Emberdoor.exe'); PassThru = $true }
  if ($Arguments) { $start.ArgumentList = $Arguments }
  return Start-Process @start
}

function Stop-App {
  foreach ($process in Get-Process -Name 'Emberdoor' -ErrorAction SilentlyContinue) { [void]$process.CloseMainWindow() }
  Start-Sleep -Seconds 5
  $left = @(Get-Process -Name 'Emberdoor' -ErrorAction SilentlyContinue)
  if ($left.Count -gt 0) { Note "$($left.Count) process(es) still there 5 s after closing the window"; $left | Stop-Process -Force }
}
