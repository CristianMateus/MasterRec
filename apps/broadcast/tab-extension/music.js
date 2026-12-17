// Read only when the worker asks this specific tab. Never control playback.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message !== 'song') return;
  const bar = document.querySelector('ytmusic-player-bar');
  const media = document.querySelector('#movie_player video, video.html5-main-video') ?? document.querySelector('video, audio');
  const read = selector => bar?.querySelector(selector)?.textContent?.trim().slice(0, 120) || '';
  const title = read('.title');
  const playing = title && media && !media.paused && !media.ended && !document.querySelector('.ad-showing');
  const artist = read('.byline a') || read('.byline').split(' • ')[0];
  reply({ song: playing ? { title, artist } : null });
});
