using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public sealed class MasterRecWindowIdentity
{
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    private struct PropertyKey
    {
        public Guid Format;
        public uint Id;
    }

    [StructLayout(LayoutKind.Explicit, Size = 24)]
    private struct PropVariant
    {
        [FieldOffset(0)] public ushort Type;
        [FieldOffset(8)] public IntPtr Text;
    }

    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IPropertyStore
    {
        [PreserveSig] int GetCount(out uint count);
        [PreserveSig] int GetAt(uint index, out PropertyKey key);
        [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
        [PreserveSig] int SetValue(ref PropertyKey key, ref PropVariant value);
        [PreserveSig] int Commit();
    }

    private delegate bool EnumWindow(IntPtr window, IntPtr parameter);

    [DllImport("shell32.dll")]
    private static extern int SHGetPropertyStoreForWindow(IntPtr window, ref Guid interfaceId, out IPropertyStore store);
    [DllImport("ole32.dll")]
    private static extern int PropVariantClear(ref PropVariant value);
    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindow callback, IntPtr parameter);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint owner);
    [DllImport("user32.dll")]
    private static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, StringBuilder text, int count);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr LoadImage(IntPtr instance, string name, uint type, int width, int height, uint flags);
    [DllImport("user32.dll")]
    private static extern bool DestroyIcon(IntPtr icon);
    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr kind, IntPtr icon, uint flags, uint timeout, out IntPtr result);

    private static readonly Guid AppModel = new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3");
    private readonly Dictionary<string, IntPtr[]> icons = new Dictionary<string, IntPtr[]>();
    private readonly Dictionary<IntPtr, string> assigned = new Dictionary<IntPtr, string>();
    private readonly string directory;

    public MasterRecWindowIdentity(string directory)
    {
        this.directory = directory;
    }

    private static bool SetProperty(IPropertyStore store, uint id, string text)
    {
        var key = new PropertyKey { Format = AppModel, Id = id };
        var value = new PropVariant { Type = 31, Text = Marshal.StringToCoTaskMemUni(text) }; // VT_LPWSTR
        try { return store.SetValue(ref key, ref value) >= 0; }
        finally { PropVariantClear(ref value); }
    }

    public static string ReadGroup(IntPtr window)
    {
        var interfaceId = typeof(IPropertyStore).GUID;
        IPropertyStore store;
        if (SHGetPropertyStoreForWindow(window, ref interfaceId, out store) < 0 || store == null) return null;
        try
        {
            var key = new PropertyKey { Format = AppModel, Id = 5 };
            PropVariant value;
            if (store.GetValue(ref key, out value) < 0) return null;
            try { return value.Type == 31 ? Marshal.PtrToStringUni(value.Text) : String.Empty; }
            finally { PropVariantClear(ref value); }
        }
        finally { Marshal.ReleaseComObject(store); }
    }

    private static bool AssignGroup(IntPtr window, string role, string icon)
    {
        var interfaceId = typeof(IPropertyStore).GUID;
        IPropertyStore store;
        if (SHGetPropertyStoreForWindow(window, ref interfaceId, out store) < 0 || store == null) return false;
        try
        {
            if (icon != null) SetProperty(store, 3, icon + ",0"); // PKEY_AppUserModel_RelaunchIconResource
            if (role == "AvatarCapture" || role == "AvatarControls") role = "AvatarStudio";
            return SetProperty(store, 5, "MasterRec.Windows." + role); // PKEY_AppUserModel_ID
        }
        finally { Marshal.ReleaseComObject(store); }
    }

    // All app windows, including untitled popups, belong to the dedicated browser profile.
    public static void GroupWindows(uint processId, string role)
    {
        if (role != "Broadcast" && role != "AvatarStudio") throw new ArgumentException("role");
        var className = new StringBuilder(64);
        EnumWindows((window, parameter) =>
        {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != processId || !IsWindowVisible(window)) return true;
            if (GetClassName(window, className, className.Capacity) == 0 ||
                className.ToString() != "Chrome_WidgetWin_1") return true;
            var current = ReadGroup(window);
            if (current != null && current != "MasterRec.Windows." + role)
                AssignGroup(window, role, null);
            return true;
        }, IntPtr.Zero);
    }

    public bool Apply(IntPtr window, string role)
    {
        const uint loadFromFile = 0x10, imageIcon = 1, getIcon = 0x007F, setIcon = 0x0080, skipHung = 2;
        string current;
        if (assigned.TryGetValue(window, out current) && current == role) return true;
        var iconPath = Path.Combine(directory, role + ".ico");
        if (!icons.ContainsKey(role))
        {
            var small = LoadImage(IntPtr.Zero, iconPath, imageIcon, GetSystemMetrics(49), GetSystemMetrics(50), loadFromFile);
            var large = LoadImage(IntPtr.Zero, iconPath, imageIcon, GetSystemMetrics(11), GetSystemMetrics(12), loadFromFile);
            if (small == IntPtr.Zero || large == IntPtr.Zero)
            {
                if (small != IntPtr.Zero) DestroyIcon(small);
                if (large != IntPtr.Zero) DestroyIcon(large);
                return false;
            }
            icons.Add(role, new[] { small, large });
        }
        for (int size = 0; size < 2; size++)
        {
            IntPtr oldIcon;
            var kind = new IntPtr(size);
            var read = SendMessageTimeout(window, getIcon, kind, IntPtr.Zero, skipHung, 100, out oldIcon);
            if (read != IntPtr.Zero && oldIcon != icons[role][size])
                SendMessageTimeout(window, setIcon, kind, icons[role][size], skipHung, 100, out oldIcon);
        }
        if (!AssignGroup(window, role, iconPath)) return false;
        assigned[window] = role;
        return true;
    }

    private static bool HasTitle(string title, string name)
    {
        return title == name || title.StartsWith(name + " - ", StringComparison.Ordinal) || title.StartsWith(name + " | ", StringComparison.Ordinal);
    }

    public void Update(uint[] broadcastOwners, uint[] avatarOwners, uint[] potajeOwners)
    {
        foreach (var window in new List<IntPtr>(assigned.Keys))
            if (!IsWindow(window)) assigned.Remove(window);
        var title = new StringBuilder(256);
        var className = new StringBuilder(64);
        EnumWindows((window, parameter) =>
        {
            uint owner;
            GetWindowThreadProcessId(window, out owner);
            bool broadcast = Array.IndexOf(broadcastOwners, owner) >= 0;
            bool avatar = Array.IndexOf(avatarOwners, owner) >= 0;
            bool potaje = Array.IndexOf(potajeOwners, owner) >= 0;
            if ((!broadcast && !avatar && !potaje) || !IsWindowVisible(window)) return true;
            GetClassName(window, className, className.Capacity);
            if (className.ToString() != "Chrome_WidgetWin_1") return true;
            GetWindowText(window, title, title.Capacity);
            var name = title.ToString();
            if (potaje && HasTitle(name, "Potaje Clipper")) Apply(window, "PotajeClipper");
            else if (broadcast && HasTitle(name, "MasterRec Broadcast")) Apply(window, "Broadcast");
            else if (avatar && HasTitle(name, "Avatar Studio")) Apply(window, "AvatarStudio");
            else if (avatar && HasTitle(name, "Avatar Capture")) Apply(window, "AvatarCapture");
            else if (avatar && HasTitle(name, "Avatar Live Controls")) Apply(window, "AvatarControls");
            return true;
        }, IntPtr.Zero);
    }
}
