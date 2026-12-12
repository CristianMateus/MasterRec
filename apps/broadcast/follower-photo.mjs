const hosts = {
  kick: ['files.kick.com', 'images.kick.com', 'cdn.kick.com', 'kickcdn.com'],
  tiktok: ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'tiktokv.com', 'ibyteimg.com', 'ibytedtos.com', 'byteoversea.com']
};
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const maxBytes = 512 * 1024;

function photoURL(value, platform) {
  try {
    const url = new URL(value);
    if (!Object.hasOwn(hosts, platform) || url.protocol !== 'https:' || url.port || url.username || url.password ||
      !hosts[platform].some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) return null;
    return url;
  } catch { return null; }
}

export async function fetchFollowerPhoto(value, platform) {
  if (typeof value !== 'string' || value.length > 4096) return null;
  const signal = AbortSignal.timeout(3500);
  let url = photoURL(value, platform);
  // Validate each redirect before following it. Only public platform image hosts are allowed.
  for (let hop = 0; url && hop < 3; hop++) {
    const response = await fetch(url, { redirect: 'manual', signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      url = location ? photoURL(new URL(location, url), platform) : null;
      continue;
    }
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (!response.ok || !imageTypes.has(type) || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
      await response.body?.cancel();
      return null;
    }
    const parts = [];
    let count = 0;
    for await (const chunk of response.body) {
      count += chunk.byteLength;
      if (count > maxBytes) return null;
      parts.push(chunk);
    }
    return count ? { type, data: Buffer.concat(parts, count) } : null;
  }
  return null;
}
