param(
    [int]$ServerProcessId,
    [string]$BrowserControlsTitle,
    [switch]$Broadcast,
    [switch]$ShowStudio
)

$startMinimized = $Broadcast -and !$ShowStudio

$ErrorActionPreference = 'Stop'

function Test-StudioServer([int]$StudioPort) {
    try {
        $base = "http://127.0.0.1:$StudioPort"
        $response = Invoke-WebRequest -UseBasicParsing -Uri "$base/healthz" -TimeoutSec 2 -MaximumRedirection 0
        if ($response.Content -ne 'avatar-studio-window-v1') { return $false }
        # An older server can read the new studio.mjs but still have its old route table.
        $source = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'studio.mjs') -Raw -Encoding UTF8
        $imports = [regex]::Matches($source, 'from\s+["'']\./([a-zA-Z0-9_-]+\.mjs)["'']')
        foreach ($import in $imports) {
            $module = $import.Groups[1].Value
            $asset = Invoke-WebRequest -UseBasicParsing -Uri "$base/$module" -TimeoutSec 2 -MaximumRedirection 0
            if ($asset.Headers['Content-Type'] -notmatch 'javascript') { return $false }
        }
        return $true
    } catch {
        return $false
    }
}

function Watch-AvatarWindows([string]$BrowserName, [string]$PlacementPath) {
    $created = $false
    $mutexName = if ($ServerProcessId) { "Local\AvatarStudioBrowserControls-$ServerProcessId" }
        else { 'Local\AvatarStudioLiveControls' }
    $watcher = [System.Threading.Mutex]::new($true, $mutexName, [ref]$created)
    try {
        if (!$created -and $ServerProcessId) { return }
        Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public sealed class AvatarStudioWindows
{
    private const int showNormal = 1, showMaximized = 3, showNormalWithoutActivation = 4, showMinimizedWithoutActivation = 7;
    public bool StartMinimized { get; set; }
    private readonly HashSet<IntPtr> initializedStudios = new HashSet<IntPtr>();
    private readonly HashSet<IntPtr> positionedControls = new HashSet<IntPtr>();
    private readonly HashSet<IntPtr> startedCaptures = new HashSet<IntPtr>();
    private readonly HashSet<IntPtr> pendingCaptures = new HashSet<IntPtr>();
    private readonly string placementPath;
    private Rect? lastBounds;

    [StructLayout(LayoutKind.Sequential)]
    private struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct Placement
    {
        public int Length, Flags, ShowCommand;
        public Point MinPosition, MaxPosition;
        public Rect NormalBounds;
    }

    private delegate bool WindowCallback(IntPtr window, IntPtr parameter);
    [DllImport("user32.dll")]
    private static extern bool EnumWindows(WindowCallback callback, IntPtr parameter);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder title, int capacity);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder name, int capacity);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);
    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool ShowWindowAsync(IntPtr window, int command);
    [DllImport("user32.dll", EntryPoint = "PostMessageW")]
    private static extern bool PostMessage(IntPtr window, uint message, IntPtr key, IntPtr flags);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    private static bool IsStudio(string title)
    {
        return title == "Avatar Studio" || title.StartsWith("Avatar Studio - ", StringComparison.Ordinal);
    }

    public static bool ReuseStudio(uint owner, bool activate)
    {
        var title = new StringBuilder(256);
        bool found = false;
        EnumWindows((window, parameter) =>
        {
            uint processId;
            GetWindowThreadProcessId(window, out processId);
            if (processId != owner || !IsWindowVisible(window)) return true;
            GetWindowText(window, title, title.Capacity);
            if (!IsStudio(title.ToString())) return true;
            found = true;
            if (activate)
            {
                ShowWindowAsync(window, showMaximized);
                SetForegroundWindow(window);
            }
            return false;
        }, IntPtr.Zero);
        return found;
    }

    private void StartCapture(IntPtr window)
    {
        if (startedCaptures.Contains(window) || !IsWindowVisible(window)) return;
        var placement = new Placement { Length = Marshal.SizeOf(typeof(Placement)) };
        if (!GetWindowPlacement(window, ref placement)) return;
        if (placement.ShowCommand != showMaximized && pendingCaptures.Add(window))
        {
            ShowWindowAsync(window, showMaximized);
            return;
        }
        // Address only the capture HWND. Never send keystrokes to the foreground app.
        var f11 = new IntPtr(0x7A);
        startedCaptures.Add(window);
        if (PostMessage(window, 0x0100, f11, new IntPtr(0x00570001)))
        {
            PostMessage(window, 0x0101, f11, new IntPtr(unchecked((int)0xC0570001)));
        }
    }
    [DllImport("user32.dll")]
    private static extern bool GetWindowPlacement(IntPtr window, ref Placement placement);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPlacement(IntPtr window, ref Placement placement);

    public AvatarStudioWindows(string placementPath)
    {
        this.placementPath = placementPath;
        if (String.IsNullOrEmpty(placementPath)) return;
        try
        {
            var coordinates = File.ReadAllText(placementPath).Split(',');
            var bounds = new Rect();
            if (coordinates.Length == 4 &&
                Int32.TryParse(coordinates[0], out bounds.Left) && Int32.TryParse(coordinates[1], out bounds.Top) &&
                Int32.TryParse(coordinates[2], out bounds.Right) && Int32.TryParse(coordinates[3], out bounds.Bottom) &&
                bounds.Right > bounds.Left && bounds.Bottom > bounds.Top)
                lastBounds = bounds;
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private void SaveBounds(Rect bounds)
    {
        if (bounds.Right <= bounds.Left || bounds.Bottom <= bounds.Top ||
            (lastBounds.HasValue && lastBounds.Value.Equals(bounds)))
            return;
        try
        {
            var temporaryPath = placementPath + ".tmp";
            Directory.CreateDirectory(Path.GetDirectoryName(placementPath));
            File.WriteAllText(temporaryPath, String.Format(CultureInfo.InvariantCulture, "{0},{1},{2},{3}",
                bounds.Left, bounds.Top, bounds.Right, bounds.Bottom));
            if (File.Exists(placementPath)) File.Replace(temporaryPath, placementPath, null);
            else File.Move(temporaryPath, placementPath);
            lastBounds = bounds;
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private void UpdateStudio(IntPtr window)
    {
        var placement = new Placement { Length = Marshal.SizeOf(typeof(Placement)) };
        if (!GetWindowPlacement(window, ref placement)) return;
        if (initializedStudios.Contains(window))
        {
            if (placement.ShowCommand == showNormal) SaveBounds(placement.NormalBounds);
            return;
        }

        int startup = StartMinimized ? showMinimizedWithoutActivation : showMaximized;
        if (lastBounds.HasValue)
        {
            placement.NormalBounds = lastBounds.Value;
            placement.ShowCommand = startup;
            const int asyncPlacement = 4;
            placement.Flags = asyncPlacement;
            if (SetWindowPlacement(window, ref placement))
            {
                initializedStudios.Add(window);
                return;
            }
        }
        else
        {
            SaveBounds(placement.NormalBounds);
        }
        if (ShowWindowAsync(window, startup))
            initializedStudios.Add(window);
    }

    private void PositionControls(IntPtr window)
    {
        if (positionedControls.Contains(window) || !IsWindowVisible(window)) return;
        var placement = new Placement { Length = Marshal.SizeOf(typeof(Placement)) };
        if (!GetWindowPlacement(window, ref placement)) return;

        var bounds = placement.NormalBounds;
        if (placement.ShowCommand != showNormal ||
            bounds.Right - bounds.Left > 440 || bounds.Bottom - bounds.Top > 440)
        {
            bounds.Right = bounds.Left + 360;
            bounds.Bottom = bounds.Top + 380;
            placement.NormalBounds = bounds;
            placement.Flags = 0;
            placement.ShowCommand = showNormalWithoutActivation;
            if (!SetWindowPlacement(window, ref placement)) return;
        }
        positionedControls.Add(window);
    }

    public void Update(uint browserProcessId, string browserControlsTitle)
    {
        const int extendedStyle = -20;
        const int topmostStyle = 0x0008;
        const uint noSize = 0x0001, noMove = 0x0002, noActivate = 0x0010, noOwnerZOrder = 0x0200;
        var title = new StringBuilder(256);
        var windowClass = new StringBuilder(64);
        var browserMode = !String.IsNullOrEmpty(browserControlsTitle);
        var controlsTitle = browserMode ? browserControlsTitle : "Avatar Live Controls | Avatar Studio";
        initializedStudios.RemoveWhere(window => !IsWindow(window));
        positionedControls.RemoveWhere(window => !IsWindow(window));
        startedCaptures.RemoveWhere(window => !IsWindow(window));
        pendingCaptures.RemoveWhere(window => !IsWindow(window));
        EnumWindows((window, parameter) =>
        {
            uint processId;
            GetWindowThreadProcessId(window, out processId);
            if (browserProcessId != 0 && processId != browserProcessId)
                return true;
            GetWindowText(window, title, title.Capacity);
            var windowTitle = title.ToString();
            var controls = windowTitle.StartsWith(controlsTitle, StringComparison.Ordinal);
            var studio = !browserMode && IsStudio(windowTitle);
            var capture = !browserMode && (windowTitle == "Avatar Capture" ||
                windowTitle.StartsWith("Avatar Capture - ", StringComparison.Ordinal));
            if (!controls && !studio && !capture)
                return true;
            if (browserMode)
            {
                GetClassName(window, windowClass, windowClass.Capacity);
                var className = windowClass.ToString();
                if (className != "Chrome_WidgetWin_1" && className != "MozillaWindowClass")
                    return true;
            }
            if (controls)
            {
                PositionControls(window);
                if ((GetWindowLong(window, extendedStyle) & topmostStyle) == 0)
                    SetWindowPos(window, new IntPtr(-1), 0, 0, 0, 0, noSize | noMove | noActivate | noOwnerZOrder);
            }
            if (studio && IsWindowVisible(window)) UpdateStudio(window);
            if (capture) StartCapture(window);
            return true;
        }, IntPtr.Zero);
    }
}
'@
        $windows = [AvatarStudioWindows]::new($PlacementPath)
        $windows.StartMinimized = $startMinimized
        if ($ServerProcessId) {
            $serverProcess = Get-Process -Id $ServerProcessId -ErrorAction SilentlyContinue
            if (!$serverProcess) { return }
            Write-Output 'avatar-browser-pinning-ready'
            while (!$serverProcess.HasExited) {
                [void]$windows.Update(0, $BrowserControlsTitle)
                if ($serverProcess.WaitForExit(150)) { break }
            }
            return
        }
        # Only reuse the dedicated Chromium profile, even if another tab has the same title.
        function Get-StudioBrowserId {
            $profileArgument = '--user-data-dir="?' + [regex]::Escape($profile) + '"?(?:\s|$)'
            Get-CimInstance Win32_Process -Filter "Name = '$BrowserName.exe'" |
                Where-Object { $_.CommandLine -and $_.CommandLine -match $profileArgument -and $_.CommandLine -notmatch ' --type=' } |
                Select-Object -First 1 -ExpandProperty ProcessId
        }
        $browserId = Get-StudioBrowserId
        $reused = $browserId -and [AvatarStudioWindows]::ReuseStudio($browserId, !$startMinimized)
        if (!$reused) { Start-Process -FilePath $browser -ArgumentList $arguments -WindowStyle $windowStyle }
        $identityWatcher = Join-Path $PSScriptRoot '..\..\tools\windows\Watch-MasterRecWindows.ps1'
        if (($env:MASTERREC_WINDOW_GROUPS -ne '0' -or $env:MASTERREC_WINDOW_ICONS -eq '1') -and (Test-Path -LiteralPath $identityWatcher)) {
            $identityArguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "{0}" -Application AvatarStudio' -f $identityWatcher
            Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList $identityArguments -WindowStyle Hidden -ErrorAction SilentlyContinue
        }
        if ($reused -or !$created) { return }
        $deadline = [DateTime]::UtcNow.AddSeconds(25)
        while (!$browserId -and [DateTime]::UtcNow -lt $deadline) {
            Start-Sleep -Milliseconds 350
            $browserId = Get-StudioBrowserId
        }
        if (!$browserId) { return }
        $browserProcess = Get-Process -Id $browserId -ErrorAction SilentlyContinue
        while ($browserProcess -and !$browserProcess.HasExited) {
            [void]$windows.Update($browserId, '')
            if ($browserProcess.WaitForExit(150)) { break }
        }
    } finally {
        if ($created) { $watcher.ReleaseMutex() }
        $watcher.Dispose()
    }
}

if ($ServerProcessId) {
    if (!$BrowserControlsTitle) { throw 'The browser controls window title is required.' }
    Watch-AvatarWindows
    exit
}

try {
    $node = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    $runtime = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
    if (!$node -and (Test-Path -LiteralPath $runtime -PathType Leaf)) { $node = $runtime }
    if (!$node) { throw 'Node.js was not found. Install Node.js or make node.exe available on PATH.' }

    $browser = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
        "$env:LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
        "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    ) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    if (!$browser) { throw 'Microsoft Edge or Google Chrome is required.' }

    $server = Join-Path $PSScriptRoot 'server.mjs'
    $port = @(4173, 4174) | Where-Object { Test-StudioServer $_ } | Select-Object -First 1
    foreach ($candidate in @(4173, 4174)) {
        if ($port) { break }
        $previousPort = $env:AVATAR_STUDIO_PORT
        try {
            $env:AVATAR_STUDIO_PORT = "$candidate"
            $process = Start-Process -FilePath $node -ArgumentList ('"{0}"' -f $server) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru
        } finally {
            $env:AVATAR_STUDIO_PORT = $previousPort
        }
        for ($attempt = 0; $attempt -lt 20; $attempt++) {
            if (Test-StudioServer $candidate) {
                $port = $candidate
                break
            }
            if ($process.HasExited) { break }
            Start-Sleep -Milliseconds 150
        }
        if ($port) { break }
    }
    if (!$port) { throw 'Avatar Studio could not start on port 4173 or 4174.' }

    $profile = Join-Path $env:LOCALAPPDATA 'AvatarStudio\Browser'
    $query = if ($Broadcast) { 'pin-controls=1&broadcast=1' } else { 'pin-controls=1' }
    $arguments = @(
        "--app=http://127.0.0.1:$port/?$query"
        ('--user-data-dir="{0}"' -f $profile)
        '--no-first-run'
        '--disable-popup-blocking'
        '--disable-background-mode'
        '--disable-background-timer-throttling'
        '--disable-backgrounding-occluded-windows'
        '--disable-renderer-backgrounding'
    )
    if (!$startMinimized) { $arguments += '--start-maximized' }
    $windowStyle = if ($startMinimized) { 'Minimized' } else { 'Maximized' }
    $placementPath = Join-Path (Split-Path -Parent $profile) 'StudioWindow.bounds'
    Watch-AvatarWindows ([IO.Path]::GetFileNameWithoutExtension($browser)) $placementPath
} catch {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show($_.Exception.Message, 'Avatar Studio') | Out-Null
    exit 1
}
