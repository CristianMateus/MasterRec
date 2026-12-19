// The virtual camera has a separate, fixed 720p30 contract. Keep the program,
// browser capture, muxer cadence and two-second GOP on the same tested profile.
export const programFps = 30;
export const framePeriod = 1000 / programFps;
export const keyframeFrames = programFps * 2;
export const displayVideo = () => ({
  width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: programFps, max: programFps }
});

export function captureBitrate(quality, recording) {
  return (recording ? 10 : 7) * (quality === 1080 ? 2 : 1) * 1_000_000;
}

export function previewStride(streaming, constrained, camera) {
  const target = camera || (streaming && constrained) ? 10 : streaming || constrained ? 15 : programFps;
  return Math.max(1, Math.ceil(programFps / target));
}

// A scene without an output needs a full composition instead of a cheap copy.
export function previewDue(paint, stride, hasOutput) {
  return hasOutput || paint % (stride === 1 ? 3 : 2) === 0;
}
