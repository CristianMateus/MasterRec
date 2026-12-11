param([int]$Owner)
$ErrorActionPreference = 'Stop'
$line = [Console]::ReadLine()
$bindings = @($line | ConvertFrom-Json)
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class BroadcastHotkeys {
    [StructLayout(LayoutKind.Sequential)]
    struct Message {
        public IntPtr Window;
        public uint Id;
        public UIntPtr WParam;
        public IntPtr LParam;
        public uint Time;
        public int X, Y;
        public uint Private;
    }
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr window, int id, uint mods, uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr window, int id);
    [DllImport("user32.dll")] static extern int GetMessage(out Message msg, IntPtr window, uint first, uint last);
    [DllImport("user32.dll")] static extern bool PostThreadMessage(uint thread, uint msg, UIntPtr first, IntPtr second);
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

    public static void Run(int ownerId, string[] keys, uint[] modifiers, uint[] codes) {
        var registered = new HashSet<int>();
        var conflicts = new List<string>();
        try {
            for (int i = 0; i < keys.Length; i++) {
                if (RegisterHotKey(IntPtr.Zero, i + 1, modifiers[i] | 0x4000u, codes[i])) registered.Add(i + 1);
                else conflicts.Add(keys[i]);
            }
            var thread = GetCurrentThreadId();
            using (var owner = Process.GetProcessById(ownerId)) {
                owner.Exited += (sender, args) => PostThreadMessage(thread, 0x0012, UIntPtr.Zero, IntPtr.Zero);
                owner.EnableRaisingEvents = true;
                if (owner.HasExited) return;
                Console.WriteLine("READY " + String.Join(" ", conflicts));
                Console.Out.Flush();
                if (registered.Count == 0) { owner.WaitForExit(); return; }
                Message message;
                while (GetMessage(out message, IntPtr.Zero, 0, 0) > 0) {
                    if (message.Id != 0x312) continue;
                    int id = (int)message.WParam.ToUInt32();
                    if (!registered.Contains(id)) continue;
                    Console.WriteLine("KEY " + keys[id - 1]);
                    Console.Out.Flush();
                }
            }
        } finally {
            foreach (int id in registered) UnregisterHotKey(IntPtr.Zero, id);
        }
    }
}
'@
$codes = foreach ($binding in $bindings) {
    switch -Regex ($binding.key) {
        '^Key([A-Z])$' { [uint32][char]$Matches[1] }
        '^Digit([0-9])$' { [uint32](0x30 + [int]$Matches[1]) }
        '^Numpad([0-9])$' { [uint32](0x60 + [int]$Matches[1]) }
        '^F([0-9]+)$' { [uint32](0x70 + [int]$Matches[1] - 1) }
    }
}
[BroadcastHotkeys]::Run($Owner, [string[]]@($bindings.id), [uint32[]]@($bindings.modifiers), [uint32[]]@($codes))
