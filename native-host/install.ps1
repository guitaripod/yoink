<#
  Registers the Yoink native messaging host with the
  Chromium-based browsers installed for the current user on Windows.
  Idempotent. Run with -Uninstall to remove it.

  Usage:
    powershell -ExecutionPolicy Bypass -File install.ps1
    powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall
#>
param([switch]$Uninstall)

$ErrorActionPreference = "Stop"
$HostName   = "com.guitaripod.yoink"
$ScriptDir  = Split-Path -Parent $MyInvocation.MyCommand.Path
$HostScript = Join-Path $ScriptDir "yoink_host.py"
$Wrapper    = Join-Path $ScriptDir "yoink_host.bat"
$Manifest   = Join-Path $ScriptDir "$HostName.win.json"

$Browsers = @(
  @{ Name = "Chrome";   Key = "HKCU:\Software\Google\Chrome\NativeMessagingHosts" },
  @{ Name = "Edge";     Key = "HKCU:\Software\Microsoft\Edge\NativeMessagingHosts" },
  @{ Name = "Chromium"; Key = "HKCU:\Software\Chromium\NativeMessagingHosts" },
  @{ Name = "Brave";    Key = "HKCU:\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts" },
  @{ Name = "Vivaldi";  Key = "HKCU:\Software\Vivaldi\NativeMessagingHosts" }
)

function Remove-Host {
  Write-Host "Removing Yoink native host..."
  foreach ($b in $Browsers) {
    $path = Join-Path $b.Key $HostName
    if (Test-Path $path) {
      Remove-Item $path -Force
      Write-Host "  removed for $($b.Name)"
    }
  }
  if (Test-Path $Manifest) { Remove-Item $Manifest -Force }
  if (Test-Path $Wrapper)  { Remove-Item $Wrapper -Force }
  Write-Host "Done."
}

function Install-Host {
  Write-Host "Installing Yoink native host..."

  $python = Get-Command python -ErrorAction SilentlyContinue
  if (-not $python) { $python = Get-Command python3 -ErrorAction SilentlyContinue }
  if (-not $python) { $python = Get-Command py -ErrorAction SilentlyContinue }
  if (-not $python) {
    Write-Warning "Python is required but was not found on PATH. Install it from python.org."
    exit 1
  }

  if (Get-Command yt-dlp -ErrorAction SilentlyContinue) {
    Write-Host "  yt-dlp found."
  } else {
    Write-Warning "yt-dlp is NOT on PATH yet. Install it, e.g. 'pip install -U yt-dlp' or 'winget install yt-dlp.yt-dlp'."
  }

  $wrapperText = "@echo off`r`n`"$($python.Source)`" `"$HostScript`" %*`r`n"
  [System.IO.File]::WriteAllText($Wrapper, $wrapperText)

  $json = (Get-Content (Join-Path $ScriptDir "$HostName.json") -Raw).Replace(
            "__HOST_PATH__", $Wrapper.Replace("\", "\\"))
  [System.IO.File]::WriteAllText($Manifest, $json)

  foreach ($b in $Browsers) {
    New-Item -Path $b.Key -Force | Out-Null
    New-Item -Path (Join-Path $b.Key $HostName) -Force | Out-Null
    Set-ItemProperty -Path (Join-Path $b.Key $HostName) -Name "(default)" -Value $Manifest
    Write-Host "  registered for $($b.Name)"
  }

  Write-Host ""
  Write-Host "Native host installed. Fully quit and reopen your browser, then click the"
  Write-Host "'Best quality' button on any thumbnail (or re-check from the extension popup)."
}

if ($Uninstall) { Remove-Host } else { Install-Host }
