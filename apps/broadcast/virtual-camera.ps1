param(
  [Parameter(Mandatory = $true)] [int] $Width,
  [Parameter(Mandatory = $true)] [int] $Height,
  [switch] $Buffered
)

$ErrorActionPreference = 'Stop'
try {
  Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;

public static class MasterRecCamera
{
    // Windows OBS Virtual Camera shared-memory ABI (OBS Studio, win-dshow).
    private const string MappingName = "OBSVirtualCamVideo";
    private const int QueueHeader = 96;
    private const int FrameHeader = 32;
    private const int Slots = 3;
    private const int StateOffset = 8;
    private const int Starting = 1;
    private const int Ready = 2;
    private const int Stopping = 3;

    [DllImport("winmm.dll")]
    private static extern uint timeBeginPeriod(uint period);
    [DllImport("winmm.dll")]
    private static extern uint timeEndPeriod(uint period);
    [DllImport("avrt.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr AvSetMmThreadCharacteristics(string taskName, ref uint taskIndex);
    [DllImport("avrt.dll")]
    private static extern bool AvRevertMmThreadCharacteristics(IntPtr task);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateWaitableTimerEx(IntPtr attributes, string name, uint flags, uint access);
    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetWaitableTimer(SafeWaitHandle timer, ref long due, int period, IntPtr completion, IntPtr argument, bool resume);

    private sealed class FrameTimer : WaitHandle
    {
        public static FrameTimer Open()
        {
            IntPtr handle = CreateWaitableTimerEx(IntPtr.Zero, null, 2, 0x100002);
            return handle == IntPtr.Zero ? null : new FrameTimer(handle);
        }

        private FrameTimer(IntPtr handle)
        {
            SafeWaitHandle = new SafeWaitHandle(handle, true);
        }

        public bool Schedule(long remaining)
        {
            long due = -Math.Max(1, (long)(remaining * (10000000.0 / Stopwatch.Frequency)));
            return SetWaitableTimer(SafeWaitHandle, ref due, 0, IntPtr.Zero, IntPtr.Zero, false);
        }
    }

    public static int Run(int width, int height, bool buffered)
    {
        if (width != 720 || height != 1280)
            return 1;

        int frameLength = width * height * 3 / 2;
        int slotSize = (FrameHeader + frameLength + 31) & ~31;
        int length = QueueHeader + Slots * slotSize;
        MemoryMappedFile file;
        try
        {
            // CreateNew is exclusive. Do not take over a camera already used by OBS.
            file = MemoryMappedFile.CreateNew(MappingName, length);
        }
        catch (IOException)
        {
            return 2;
        }

        using (file)
        using (var queue = file.CreateViewAccessor())
        using (var input = Console.OpenStandardInput())
        {
            for (int i = 0; i < Slots; i++)
                queue.Write(12 + 4 * i, QueueHeader + i * slotSize);
            queue.Write(28, width);
            queue.Write(32, height);
            queue.Write(40, (long)333333);
            Thread.MemoryBarrier();
            queue.Write(StateOffset, Starting);
            Console.WriteLine("READY");

            bool preciseTimer = timeBeginPeriod(1) == 0;
            uint taskIndex = 0;
            IntPtr captureTask = AvSetMmThreadCharacteristics("Capture", ref taskIndex);
            try
            {
                PublishFrames(input, queue, frameLength, slotSize, buffered);
            }
            finally
            {
                queue.Write(StateOffset, Stopping);
                if (captureTask != IntPtr.Zero) AvRevertMmThreadCharacteristics(captureTask);
                if (preciseTimer) timeEndPeriod(1);
            }
        }
        return 0;
    }

    private static void PublishFrames(Stream input, MemoryMappedViewAccessor queue, int frameLength, int slotSize, bool buffered)
    {
        // Fragmented MP4 can deliver several captured frames together.
        // Leave room for bursts from the decoder on both sides of the target.
        // Two more frames of startup reserve at 30 Hz cost about 67 ms.
        int bufferDepth = buffered ? 18 : 10;
        int prefill = buffered ? 11 : 5;
        // The view stays open for this loop. Copy each frame in bulk to avoid marshalling every byte.
        IntPtr view = IntPtr.Add(queue.SafeMemoryMappedViewHandle.DangerousGetHandle(), checked((int)queue.PointerOffset));
        var sync = new object();
        var pending = new Queue<byte[]>(bufferDepth);
        var spare = new Queue<byte[]>(bufferDepth + 2);
        for (int i = 0; i < bufferDepth + 2; i++) spare.Enqueue(new byte[frameLength]);
        int dropped = 0;
        using (var finished = new ManualResetEvent(false))
        using (var timer = FrameTimer.Open())
        {
            var reader = new Thread(delegate()
            {
                byte[] next;
                lock (sync) next = spare.Dequeue();
                try
                {
                    while (ReadFrame(input, next))
                    {
                        lock (sync)
                        {
                            if (pending.Count == bufferDepth)
                            {
                                spare.Enqueue(pending.Dequeue());
                                dropped++;
                            }
                            pending.Enqueue(next);
                            next = spare.Dequeue();
                            Monitor.Pulse(sync);
                        }
                    }
                }
                catch (IOException) { }
                finally
                {
                    lock (sync)
                    {
                        finished.Set();
                        Monitor.Pulse(sync);
                    }
                }
            });
            reader.IsBackground = true;
            reader.Start();

            lock (sync)
                while (pending.Count < prefill && !finished.WaitOne(0)) Monitor.Wait(sync);

            // Keep a short buffer so arriving bursts don't replace frames that could still be shown.
            uint sequence = 0;
            int repeated = 0;
            byte[] current = null;
            long period = Stopwatch.Frequency / 30;
            long start = Stopwatch.GetTimestamp();
            long deadline = start;
            long nextReport = deadline + Stopwatch.Frequency * 2;
            var waits = timer == null ? null : new WaitHandle[] { finished, timer };
            while (!finished.WaitOne(0))
            {
                long tick = Stopwatch.GetTimestamp();
                int overflow;
                lock (sync)
                {
                    if (pending.Count > 0)
                    {
                        if (current != null) spare.Enqueue(current);
                        current = pending.Dequeue();
                    }
                    else repeated++;
                    overflow = dropped;
                }
                sequence++;
                int slot = QueueHeader + (int)(sequence % Slots) * slotSize;
                long nanoseconds = (long)(tick * (1000000000.0 / Stopwatch.Frequency));
                queue.Write(0, sequence);
                queue.Write(slot, nanoseconds);
                Marshal.Copy(current, 0, IntPtr.Add(view, slot + FrameHeader), frameLength);
                Thread.MemoryBarrier();
                queue.Write(4, sequence);
                queue.Write(StateOffset, Ready);
                if (sequence == 1) Console.WriteLine("LIVE");
                if (tick >= nextReport)
                {
                    WriteStats(sequence, repeated, overflow, tick - start);
                    nextReport = tick + Stopwatch.Frequency * 2;
                }
                deadline += period;
                long now = Stopwatch.GetTimestamp();
                if (deadline <= now) deadline += ((now - deadline) / period + 1) * period;
                if (timer != null && timer.Schedule(deadline - now))
                {
                    if (WaitHandle.WaitAny(waits) == 0) break;
                }
                else
                {
                    int delay = (int)Math.Ceiling((deadline - now) * 1000.0 / Stopwatch.Frequency);
                    if (finished.WaitOne(delay)) break;
                }
            }
            reader.Join();
            WriteStats(sequence, repeated, dropped, Stopwatch.GetTimestamp() - start);
        }
    }

    private static void WriteStats(uint frames, int repeated, int dropped, long elapsed)
    {
        long milliseconds = (long)(elapsed * (1000.0 / Stopwatch.Frequency));
        Console.WriteLine("STATS {0} {1} {2} {3}", frames, repeated, dropped, milliseconds);
    }

    private static bool ReadFrame(Stream input, byte[] frame)
    {
        int offset = 0;
        while (offset < frame.Length)
        {
            int read = input.Read(frame, offset, frame.Length - offset);
            if (read == 0) return false;
            offset += read;
        }
        return true;
    }
}
'@
  $result = [MasterRecCamera]::Run($Width, $Height, $Buffered.IsPresent)
  if ($result -eq 2) { [Console]::WriteLine('BUSY') }
  exit $result
} catch {
  [Console]::WriteLine('FAILED')
  exit 1
}
