export async function createCameraEncoder(projectorWidth) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  const config = {
    codec: 'avc1.420020', width: 720, height: 1280, framerate: 30, bitrate: 6500000,
    bitrateMode: 'constant', latencyMode: 'realtime', hardwareAcceleration: 'prefer-hardware',
    avc: { format: 'annexb' }
  };
  if (projectorWidth) Object.assign(config, {
    codec: 'avc1.4d0028', width: projectorWidth, height: projectorWidth*16/9,
    bitrate: projectorWidth===1080 ? 24000000 : 12000000, avc:{format:'avc'}
  });
  try {
    const support = await VideoEncoder.isConfigSupported(config);
    if (!support.supported) return null;
    return (output, error) => {
      const encoder = new VideoEncoder({ output, error });
      try { encoder.configure(config); }
      catch (failure) {
        encoder.close();
        throw failure;
      }
      let lastKeyframe = -Infinity;
      return {
        encode(canvas) {
          if (encoder.state !== 'configured' || encoder.encodeQueueSize >= 2) return;
          const timestamp = Math.round(performance.now() * 1000);
          const keyFrame = timestamp - lastKeyframe >= 1000000;
          const frame = new VideoFrame(canvas, { timestamp });
          try {
            encoder.encode(frame, { keyFrame });
            if (keyFrame) lastKeyframe = timestamp;
          } finally { frame.close(); }
        },
        async flush() { if (encoder.state === 'configured') await encoder.flush(); },
        close() { if (encoder.state !== 'closed') encoder.close(); }
      };
    };
  } catch { return null; }
}
