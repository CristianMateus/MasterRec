$ErrorActionPreference = 'Stop'
$created = $false
$mutex = [System.Threading.Mutex]::new($true, 'Local\MasterRecWindowIdentity', [ref]$created)

try {
    if (!$created) { return }
    Add-Type -Path (Join-Path $PSScriptRoot 'WindowIdentity.cs')
    $windows = [MasterRecWindowIdentity]::new((Join-Path $PSScriptRoot 'icons'))
    $broadcastProfile = Join-Path $env:LOCALAPPDATA 'MasterRecBroadcast\Browser'
    $avatarProfile = Join-Path $env:LOCALAPPDATA 'AvatarStudio\Browser'
    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    do {
        $browsers = Get-CimInstance Win32_Process -Filter "(Name = 'msedge.exe' OR Name = 'chrome.exe') AND CommandLine LIKE '%--user-data-dir=%'" |
            Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '\s--type=' }
        $broadcast = @($browsers | Where-Object { $_.CommandLine.IndexOf($broadcastProfile, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)
        $avatar = @($browsers | Where-Object { $_.CommandLine.IndexOf($avatarProfile, [StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)
        $windows.Update([uint32[]]$broadcast, [uint32[]]$avatar)
        if ($broadcast.Count -or $avatar.Count) { $deadline = [DateTime]::UtcNow.AddSeconds(30) }
        Start-Sleep -Milliseconds 900
    } while ([DateTime]::UtcNow -lt $deadline)
} finally {
    if ($created) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
