// Read only when the worker asks this specific tab. Never control playback.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message === 'music-ready') {
    reply(true);
    return;
  }
  if (message !== 'song') return;
  const bar = document.querySelector('ytmusic-player-bar');
  const media = document.querySelector('ytmusic-player #movie_player video') ??
    document.querySelector('#movie_player video, ytmusic-player video, video.html5-main-video') ??
    document.querySelector('video, audio');
  const read = selector => bar?.querySelector(selector)?.textContent?.trim().slice(0, 120) || '';
  const title = read('.title');
  if (document.querySelector('.ad-showing') || media?.paused || media?.ended) return reply({ song: null });
  if (!title || !media) return reply({ loading: true });
  const artist = read('.byline a') || read('.byline').split(' • ')[0];
  reply({ song: { title, artist } });
});
