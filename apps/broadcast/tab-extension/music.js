// Read only when the worker asks this specific tab. Never control playback.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message === 'music-ready') {
    reply(true);
    return;
  }
  if (message !== 'song') return;
  lastRead=Date.now();
  const bar = document.querySelector('ytmusic-player-bar');
  const media = document.querySelector('ytmusic-player #movie_player video') ??
    document.querySelector('#movie_player video, ytmusic-player video, video.html5-main-video') ??
    document.querySelector('video, audio');
  const read = selector => bar?.querySelector(selector)?.textContent?.trim().slice(0, 120) || '';
  const title = read('.title');
  if (document.querySelector('.ad-showing') || media?.paused || media?.ended) return reply({ song: null });
  if (!title || !media) return reply({ loading: true });
  const artist = read('.byline a') || read('.byline').split(' • ')[0];
  // Only read the rows following the selected item in the player queue.
  // Missing or ambiguous markers must never promote a recommendation to "next".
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
  reply({ song: { title, artist, upcoming } });
});
let lastRead = 0;
function announceReader() {
  if (Date.now()-lastRead > 7000 && chrome.runtime?.id)
    void chrome.runtime.sendMessage({resumeLive:'music'}).catch(()=>{});
}
window.addEventListener('pageshow',announceReader);
setInterval(announceReader,8000);
announceReader();
