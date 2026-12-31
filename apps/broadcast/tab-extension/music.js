// Scope commands to the exact element seen in the last successful read.
const players = new WeakMap();
function nextButton(bar) {
  const target = bar?.querySelector('.next-button, #next-button, [aria-label="Next"], [aria-label="Siguiente"]');
  const button = target?.querySelector('button') ?? target;
  if (button && !button.closest('[disabled],[aria-disabled="true"],[hidden]')) return button;
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message === 'music-ready') {
    reply(true);
    return;
  }
  const control = message?.musicControl;
  if (message !== 'song' && !control) return;
  lastRead=Date.now();
  const bar = document.querySelector('ytmusic-player-bar');
  const media = document.querySelector('ytmusic-player #movie_player video') ??
    document.querySelector('#movie_player video, ytmusic-player video, video.html5-main-video') ??
    document.querySelector('video, audio');
  const candidates = document.querySelectorAll('ytmusic-player video, #movie_player video');
  const read = selector => bar?.querySelector(selector)?.textContent?.trim().slice(0, 120) || '';
  const title = read('.title');
  const artist = read('.byline a') || read('.byline').split(' • ')[0];
  const ad = document.querySelector('.ad-showing');
  let player;
  if (candidates.length === 1 && candidates[0] === media) {
    if (!players.has(media)) players.set(media, {id:crypto.randomUUID()});
    const state = players.get(media);
    const {id} = state;
    // Do not apply a delayed skip to a different song in the same video element.
    const identity = JSON.stringify([title,artist,bar?.querySelector('.title a')?.href,media.currentSrc]);
    if (state.identity !== identity) {
      state.identity = identity;
      state.track = crypto.randomUUID();
    }
    const playable = title && !ad && !media.ended;
    const skip = playable && nextButton(bar);
    if (control?.id === id && control.expires > Date.now()) {
      if (Number.isInteger(control.volume) && control.volume >= 0 && control.volume <= 100)
        media.volume = control.volume / 100;
      if (typeof control.muted === 'boolean') media.muted = control.muted;
      if (playable && control.track === state.track && control.token && state.last !== control.token) {
        state.last = control.token;
        if (control.transport === 'pause' && !media.paused) media.pause();
        if (control.transport === 'resume' && media.paused) void media.play().catch(()=>{});
        if (control.transport === 'skip' && skip) skip.click();
      }
    }
    player = { id, volume: Math.round(media.volume * 100), muted: media.muted,
      ...(playable && {track:state.track, paused:media.paused, canSkip:!!skip}) };
  }
  if (ad || media?.paused || media?.ended) return reply({ player, song: null });
  // A freshly opened music tab can accept its first request before a player exists.
  if (!title && !media && document.readyState !== 'loading' &&
      document.querySelector('ytmusic-app, ytmusic-search-box, ytmusic-search-box-renderer'))
    return reply({song:null});
  if (!title || !media) return reply({ loading: true });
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
  reply({ player, song: { title, artist, upcoming } });
});
let lastRead = 0;
function announceReader() {
  if (Date.now()-lastRead > 7000 && chrome.runtime?.id)
    void chrome.runtime.sendMessage({resumeLive:'music'}).catch(()=>{});
}
window.addEventListener('pageshow',announceReader);
setInterval(announceReader,8000);
announceReader();
