chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || message !== 'metadata') return;
  const player = document.querySelector('ytmusic-player-bar');
  const media = document.querySelector('video, audio');
  if (!player || !media || media.paused || media.ended || document.querySelector('.ad-showing')) return reply(null);
  const read = selector => player.querySelector(selector)?.textContent?.trim().slice(0, 120) ?? '';
  const title = read('.title');
  const artist = read('.byline a') || read('.byline').split(' • ')[0];
  reply(title ? { title, artist } : null);
});
