export const bitrates = [2500, 3000, 3500, 4500, 5000, 6000];

export function videoRateKbps(quality, kick, bitrate) {
  return Number(bitrate) || (Number(quality) === 1080 ? (kick ? 5000 : 5500) : 3500);
}

export function uploadKbps(video, count) {
  return count * (video + 128);
}

export function plannedUpload(outputs, library) {
  let total = 0;
  for (const { settings, session } of outputs) {
    if (session) {
      total += session.uploadKbps ?? 0;
      continue;
    }
    if (!settings?.enabled || !['both', 'stream'].includes(settings.mode)) continue;
    const targets = library.filter(item => settings.destinations.includes(item.id));
    const quality = settings.streamQuality === '720' ? 720 : settings.quality;
    total += uploadKbps(videoRateKbps(quality, targets.some(item => item.platform === 'kick'), settings.streamBitrate), targets.length);
  }
  return total;
}
