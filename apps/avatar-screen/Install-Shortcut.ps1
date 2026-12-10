param([string]$DesktopDirectory)

$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell

if (!$DesktopDirectory) {
    $DesktopDirectory = [Environment]::GetFolderPath('DesktopDirectory')
}
if (!$DesktopDirectory -or !(Test-Path -LiteralPath $DesktopDirectory -PathType Container)) {
    $knownFolders = @("$env:OneDrive\Desktop", "$env:OneDrive\Escritorio", "$env:USERPROFILE\Desktop",
        "$env:USERPROFILE\OneDrive\Escritorio")
    $DesktopDirectory = $knownFolders | Where-Object { Test-Path -LiteralPath $_ -PathType Container } | Select-Object -First 1
}
if (!$DesktopDirectory) { throw 'Could not locate the Windows desktop. Pass its path using -DesktopDirectory.' }

$launcher = Join-Path $PSScriptRoot 'Launch-Avatar-Studio.ps1'
$path = Join-Path $DesktopDirectory 'Avatar Studio.lnk'
$shortcut = $shell.CreateShortcut($path)
$shortcut.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$shortcut.Arguments = '-NoLogo -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $launcher
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.Description = 'Open Avatar Studio'
$shortcut.IconLocation = (Join-Path $PSScriptRoot 'avatar-studio.ico') + ',0'
$shortcut.Save()
Write-Output $shortcut.FullName
