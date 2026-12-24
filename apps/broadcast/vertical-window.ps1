param([Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{32}$')][string]$Id,
    [ValidateSet(720,1080)][int]$Width = 1080, [ValidateRange(0,512)][int]$Inset, [ValidateRange(0,64)][int]$Border)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Windows.Forms,System.Drawing -TypeDefinition @'
using System;
using System.Text;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Drawing;
public class CaptureForm : Form {
    protected override void WndProc(ref Message m) {
        base.WndProc(ref m);
        // WM_GETMINMAXINFO. Allow tall windows on landscape screens.
        if (m.Msg == 0x24) {
            Marshal.WriteInt32(m.LParam,32,4096);
            Marshal.WriteInt32(m.LParam,36,4096);
        }
    }
}
public static class VerticalWindow {
    delegate bool Callback(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr data);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int length);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int w, int h, uint flags);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr hwnd, int index, int style);
    [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr hwnd, IntPtr parent);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd, int msg, IntPtr w, IntPtr l);
    public static void Fit(string id, int width, int inset, int border) {
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        IntPtr child = IntPtr.Zero;
        EnumWindows(delegate(IntPtr hwnd, IntPtr data) {
            var title = new StringBuilder(256);
            GetWindowText(hwnd, title, title.Capacity);
            if (!title.ToString().StartsWith("MasterRec-Vertical-" + id, StringComparison.Ordinal)) return true;
            int pid;
            GetWindowThreadProcessId(hwnd, out pid);
            string name = Process.GetProcessById(pid).ProcessName;
            if (name != "msedge" && name != "chrome") return true;
            child = hwnd;
            return false;
        }, IntPtr.Zero);
        if (child == IntPtr.Zero) throw new Exception();
        var nameTag = Environment.GetEnvironmentVariable("MASTERREC_TEST_PROJECTOR") == "1" ? "MasterRec - Ensayo aislado" : "MasterRec - TikTok 9x16";
        if (Environment.GetEnvironmentVariable("MASTERREC_DIRECT") == "1" && nameTag == "MasterRec - TikTok 9x16")
            nameTag = "MasterRec - TikTok GPU Directo";
        using (var form = new CaptureForm { Text = nameTag, FormBorderStyle = FormBorderStyle.None,
            StartPosition = FormStartPosition.Manual, Location = new Point(0,0), ClientSize = new Size(width,width*16/9) })
        using (var timer = new Timer { Interval = 250 }) {
            // WS_CHILD without the resizable caption. Chromium still paints its toolbar.
            int style = GetWindowLong(child,-16);
            SetWindowLong(child,-16,(style & ~unchecked((int)0x80CF0000)) | 0x40000000);
            SetParent(child,form.Handle);
            if (GetParent(child) != form.Handle) {
                SetWindowLong(child,-16,style);
                throw new Exception();
            }
            // Clip the browser chrome outside the host. No per-frame pixel transfer.
            int height = width * 16 / 9;
            SetWindowPos(child, IntPtr.Zero,-border,-inset-border,width+2*border,height+inset+2*border,0x34);
            bool closing = false;
            bool right = false;
            timer.Tick += delegate {
                if (GetParent(child) != form.Handle) { form.Close(); return; }
                var title = new StringBuilder(128);
                GetWindowText(child,title,title.Capacity);
                bool moveRight = title.ToString().StartsWith("MasterRec-Right-" + id, StringComparison.Ordinal);
                if (moveRight == right) return;
                right = moveRight;
                var area = Screen.PrimaryScreen.WorkingArea;
                SetWindowPos(form.Handle,IntPtr.Zero,right ? area.Right-width : area.Left,area.Top,0,0,0x15);
            };
            form.FormClosing += delegate(object sender, FormClosingEventArgs e) {
                if (GetParent(child) != form.Handle) return;
                e.Cancel = true;
                if (!closing) PostMessage(child,0x10,IntPtr.Zero,IntPtr.Zero);
                closing = true;
            };
            form.Shown += delegate {
                SetWindowLong(form.Handle,-16,GetWindowLong(form.Handle,-16) | int.MinValue);
                SetWindowPos(form.Handle,IntPtr.Zero,0,0,width,height,0x14);
                Console.WriteLine("READY " + form.Handle.ToInt64());
            };
            timer.Start();
            Application.Run(form);
        }
    }
}
'@
[VerticalWindow]::Fit($Id,$Width,$Inset,$Border)
