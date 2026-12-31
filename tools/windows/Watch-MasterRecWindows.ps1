param([ValidateSet('Broadcast','AvatarStudio')][string]$Application)

$ErrorActionPreference = 'Stop'
if ($Application -and $env:MASTERREC_WINDOW_GROUPS -ne '0' -and $env:MASTERREC_WINDOW_ICONS -ne '1') {
    # Resolve the actual browser owner, including launches forwarded to an existing instance.
    $folder = if ($Application -eq 'Broadcast') { 'MasterRecBroadcast' } else { 'AvatarStudio' }
    $profile = Join-Path $env:LOCALAPPDATA "$folder\Browser"
    $argument = '(?:^|\s)"?--user-data-dir="?' + [regex]::Escape($profile) + '"?(?:\s|$)'
    $session = [Diagnostics.Process]::GetCurrentProcess().SessionId
    $filter = "SessionId = $session AND (Name = 'msedge.exe' OR Name = 'chrome.exe')"
    $deadline = [DateTime]::UtcNow.AddSeconds(25)
    do {
        $owner = Get-CimInstance Win32_Process -Filter $filter -Property ProcessId,CommandLine |
            Where-Object { $_.CommandLine -match $argument -and $_.CommandLine -notmatch '\s--type=' } |
            Select-Object -First 1
        if ($owner) {
            $browser = Get-Process -Id $owner.ProcessId -ErrorAction SilentlyContinue
            if ($browser -and !$browser.HasExited) { break }
        }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    if (!$browser -or $browser.HasExited) { return }
    $created = $false
    $mutex = [Threading.Mutex]::new($true, "Local\MasterRecGroup-$($browser.Id)", [ref]$created)
    try {
        if (!$created) { return }
        Add-Type -Path (Join-Path $PSScriptRoot 'WindowIdentity.cs')
        while (!$browser.HasExited) {
            [MasterRecWindowIdentity]::GroupWindows($browser.Id, $Application)
            if ($browser.WaitForExit(1500)) { break }
        }
    } finally {
        if ($created) { $mutex.ReleaseMutex() }
        $mutex.Dispose()
    }
    return
}

# Legacy icon handling remains opt-in, including calls from older launchers.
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
