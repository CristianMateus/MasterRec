$ErrorActionPreference = 'Stop'
# Use Windows' native app grouping unless the operator explicitly opts in.
# This gate covers Broadcast, Avatar Studio and Potaje, including older launchers.
if ($env:MASTERREC_WINDOW_ICONS -ne '1') { return }
$created = $false
$mutex = [System.Threading.Mutex]::new($true, 'Local\MasterRecWindowIdentity', [ref]$created)

try {
    if (!$created) { return }
    Add-Type -Path (Join-Path $PSScriptRoot 'WindowIdentity.cs')
    $windows = [MasterRecWindowIdentity]::new((Join-Path $PSScriptRoot 'icons'))
    $broadcastProfile = Join-Path $env:LOCALAPPDATA 'MasterRecBroadcast\Browser'
    $avatarProfile = Join-Path $env:LOCALAPPDATA 'AvatarStudio\Browser'
    $potajeProfile = Join-Path $env:LOCALAPPDATA 'PotajeClipper\Browser'
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    $nextScan = [DateTime]::MinValue
    do {
        # Keep the icon handles alive without polling WMI on every window pass.
        if ([DateTime]::UtcNow -ge $nextScan) {
            $browsers = Get-CimInstance Win32_Process -Property Name,CommandLine,ProcessId -Filter "(Name = 'msedge.exe' OR Name = 'chrome.exe') AND CommandLine LIKE '%--user-data-dir=%'" |
                Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '\s--type=' }
            $broadcast = @($browsers | Where-Object { $_.CommandLine.IndexOf($broadcastProfile, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)
            $avatar = @($browsers | Where-Object { $_.CommandLine.IndexOf($avatarProfile, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)
            $potaje = @($browsers | Where-Object { $_.CommandLine.IndexOf($potajeProfile, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)
            $nextScan = [DateTime]::UtcNow.AddSeconds(10)
        }
        $windows.Update([uint32[]]$broadcast, [uint32[]]$avatar, [uint32[]]$potaje)
        if ($broadcast.Count -or $avatar.Count -or $potaje.Count) { $deadline = [DateTime]::UtcNow.AddSeconds(30) }
        Start-Sleep -Milliseconds 2000
    } while ([DateTime]::UtcNow -lt $deadline)
} finally {
    if ($created) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
