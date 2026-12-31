$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSScriptRoot 'WindowIdentity.cs')
$launcher = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '..\..\apps\avatar-screen\Launch-Avatar-Studio.ps1')
Add-Type -TypeDefinition ([regex]::Match($launcher, "(?s)Add-Type -TypeDefinition @'(.*?)'@").Groups[1].Value)
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class GroupProbe {
    delegate bool Callback(IntPtr w, IntPtr p);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback cb, IntPtr p);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr w, uint msg, IntPtr a, IntPtr b);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr w);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr w);
    public static IntPtr[] Visible(uint id) {
        var result = new List<IntPtr>();
        EnumWindows((w,p) => {
            uint owner;
            GetWindowThreadProcessId(w, out owner);
            if (owner == id && IsWindowVisible(w)) result.Add(w);
            return true;
        }, IntPtr.Zero);
        return result.ToArray();
    }
}
'@
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
$temp = Join-Path ([IO.Path]::GetTempPath()) ("MasterRec test " + [guid]::NewGuid())
$previous = $env:LOCALAPPDATA
$active = @{}
function Open-TestApp($role) {
    $folder = if ($role -eq 'Broadcast') { 'MasterRecBroadcast' } else { 'AvatarStudio' }
    $profile = Join-Path $temp "$folder\Browser"
    $url = ([uri](Join-Path $temp "$role.html")).AbsoluteUri
    $active[$role] = Start-Process $edge -ArgumentList "--user-data-dir=`"$profile`" --app=$url --no-first-run --disable-popup-blocking --disable-background-mode" -WindowStyle Hidden -PassThru
    $script = Join-Path $PSScriptRoot 'Watch-MasterRecWindows.ps1'
    try {
        $env:LOCALAPPDATA = $temp
        $watch = Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$script`" -Application $role" -WindowStyle Hidden -PassThru
    } finally { $env:LOCALAPPDATA = $previous }
    for ($i=0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 500
        $handles = [GroupProbe]::Visible($active[$role].Id)
        $ids = @($handles | ForEach-Object { [MasterRecWindowIdentity]::ReadGroup($_) })
        if ($ids.Count -ge 2 -and !($ids -ne "MasterRec.Windows.$role")) {
            "$role $ids"
            if ($role -eq 'AvatarStudio') {
                $studio = [AvatarStudioWindows]::new((Join-Path $temp 'StudioWindow.bounds'))
                $studio.StartMinimized = $true
                $studio.Update($active[$role].Id, '')
                Start-Sleep -Milliseconds 500
                $main = @($handles | Where-Object { [GroupProbe]::IsIconic($_) })
                if ($main.Count -ne 1) { throw 'Expected one minimized studio' }
                if (![AvatarStudioWindows]::ReuseStudio($active[$role].Id, $true)) { throw 'Studio not reused' }
                Start-Sleep -Milliseconds 500
                if (![GroupProbe]::IsZoomed($main[0])) { throw 'Studio not maximized' }
            }
            return
        }
        if ($watch.HasExited) { throw "Watcher exited $($watch.ExitCode)" }
    }
    throw "Expected two grouped windows for $role. Found $ids"
}
function Close-TestApp($role) {
    $process = $active[$role]
    if (!$process.HasExited) {
        foreach ($handle in [GroupProbe]::Visible($process.Id)) {
            [void][GroupProbe]::PostMessage($handle, 0x10, 0, 0)
        }
        if (!$process.WaitForExit(8000)) { throw "Close timed out for $role" }
    }
    $active.Remove($role)
}
try {
    if ($env:MASTERREC_WINDOW_ICONS -eq '1' -or $env:MASTERREC_WINDOW_GROUPS -eq '0') { throw 'Run with default grouping settings' }
    [void][IO.Directory]::CreateDirectory($temp)
    foreach ($role in 'Broadcast','AvatarStudio') {
        $title = if ($role -eq 'Broadcast') { 'MasterRec Broadcast' } else { 'Avatar Studio' }
        Set-Content -LiteralPath (Join-Path $temp "$role.html") -Value "<title>$title</title><body>$role test<script>window.open('popup.html','aux','popup,width=400,height=300')</script>"
    }
    Set-Content -LiteralPath (Join-Path $temp 'popup.html') -Value '<title>Auxiliary</title>Test'
    foreach ($first in 'Broadcast','AvatarStudio') {
        $second = if ($first -eq 'Broadcast') { 'AvatarStudio' } else { 'Broadcast' }
        Open-TestApp $first
        Open-TestApp $second
        Close-TestApp $first
        Open-TestApp $first
        Close-TestApp $second
        Close-TestApp $first
    }
} finally {
    $env:LOCALAPPDATA = $previous
    foreach ($role in @($active.Keys)) { Close-TestApp $role }
    if ((Test-Path -LiteralPath $temp) -and (Split-Path (Resolve-Path -LiteralPath $temp).Path -Parent) -eq [IO.Path]::GetTempPath().TrimEnd('\')) {
        # Edge's crash reporter may still hold metrics files after the last window exits.
        for ($i=0; $i -lt 15; $i++) {
            Start-Sleep -Seconds 1
            Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
            if (!(Test-Path -LiteralPath $temp)) { break }
        }
        if (Test-Path -LiteralPath $temp) { Write-Warning "Edge still holds test files in $temp" }
    }
}
