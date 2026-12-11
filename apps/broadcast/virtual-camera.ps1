param(
  [Parameter(Mandatory = $true)] [int] $Width,
  [Parameter(Mandatory = $true)] [int] $Height
)

$ErrorActionPreference = 'Stop'
try {
  Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Threading;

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

    public static int Run(int width, int height)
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

            try
            {
                PublishFrames(input, queue, frameLength, slotSize);
            }
            finally
            {
                queue.Write(StateOffset, Stopping);
            }
        }
        return 0;
    }

    private static void PublishFrames(Stream input, MemoryMappedViewAccessor queue, int frameLength, int slotSize)
    {
        var sync = new object();
        var available = new byte[frameLength];
        bool hasFrame = false;
        using (var finished = new ManualResetEvent(false))
        {
            var reader = new Thread(delegate()
            {
                var next = new byte[frameLength];
                try
                {
                    while (ReadFrame(input, next))
                    {
                        lock (sync)
                        {
                            var previous = available;
                            available = next;
                            next = previous;
                            hasFrame = true;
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
                while (!hasFrame && !finished.WaitOne(0)) Monitor.Wait(sync);

            // Keep the DirectShow device fed at a fixed rate between incoming WebM chunks.
            uint sequence = 0;
            long period = Stopwatch.Frequency / 30;
            long deadline = Stopwatch.GetTimestamp();
            while (!finished.WaitOne(0))
            {
                long tick = Stopwatch.GetTimestamp();
                sequence++;
                int slot = QueueHeader + (int)(sequence % Slots) * slotSize;
                long nanoseconds = (long)(tick * (1000000000.0 / Stopwatch.Frequency));
                queue.Write(0, sequence);
                queue.Write(slot, nanoseconds);
                lock (sync)
                    queue.WriteArray(slot + FrameHeader, available, 0, frameLength);
                Thread.MemoryBarrier();
                queue.Write(4, sequence);
                queue.Write(StateOffset, Ready);
                if (sequence == 1) Console.WriteLine("LIVE");
                deadline = Math.Max(deadline + period, tick + 1);
                int delay = (int)Math.Max(0, (deadline - Stopwatch.GetTimestamp()) * 1000 / Stopwatch.Frequency);
                if (finished.WaitOne(delay)) break;
            }
            reader.Join();
        }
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
  $result = [MasterRecCamera]::Run($Width, $Height)
  if ($result -eq 2) { [Console]::WriteLine('BUSY') }
  exit $result
} catch {
  [Console]::WriteLine('FAILED')
  exit 1
}
