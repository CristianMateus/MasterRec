chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message !== 'metadata') return;
  const player = document.querySelector('ytmusic-player-bar');
  const media = document.querySelector('video, audio');
  if (!player || !media || media.paused || media.ended || document.querySelector('.ad-showing')) return reply(null);
  const read = selector => player.querySelector(selector)?.textContent?.trim().slice(0, 120) ?? '';
  const title = read('.title');
  const artist = read('.byline a') || read('.byline').split(' • ')[0];
  if (!title) return reply(null);
  const rows = [...document.querySelectorAll('ytmusic-player-queue ytmusic-player-queue-item')];
  const current = rows.filter(row => row.matches('[selected]:not([selected="false"]), [aria-current="true"], [playing]:not([playing="false"])'));
  const upcoming = [];
  const field = (row, selector) => row.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 100) || '';
  const titleSelector = '.song-title, #song-title, .title';
  if (current.length === 1 && field(current[0], titleSelector) === title.replace(/\s+/g, ' ').slice(0,100)) {
    for (const row of rows.slice(rows.indexOf(current[0]) + 1, rows.indexOf(current[0]) + 11)) {
      const next = field(row, titleSelector);
      if (!next) break;
      upcoming.push({ title: next, artist: field(row, '.byline, #byline, .subtitle').split(' • ')[0] });
    }
  }
  reply({ title, artist, ...(upcoming.length ? { upcoming } : {}) });
});
