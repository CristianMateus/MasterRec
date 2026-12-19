import { programFps } from './web/video-profile.mjs';

// A constant-rate video packet represents one slot even when the muxer has
// already advanced its audio clock. Catch-up bursts cannot fill missing slots.
export function streamRate(previous, current) {
  const frames = current.frames - previous.frames;
  const repeated = current.duplicate - previous.duplicate;
  const elapsed = current.time - previous.time;
  if (elapsed <= 0 || frames < 0 || repeated < 0) return undefined;
  const unique = Math.max(0, frames - repeated);
  return unique * 1000 / Math.max(elapsed, frames * 1000 / programFps);
}

export function streamClock() {
  let recent, interval;
  return (time, frames, duplicate) => {
    const current = { time, frames, duplicate };
    recent ??= current;
    interval ??= current;
    const result = {};
    if (time - recent.time >= 3000) {
      result.rate = streamRate(recent, current);
      recent = current;
    }
    if (time - interval.time >= 10000) {
      result.intervalRate = streamRate(interval, current);
      interval = current;
    }
    return result;
  };
}
