chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !/^http:\/\/127\.0\.0\.1:4790\/(?:\?desktop=1)?$/.test(sender.url) || message !== 'now-playing') return;
  async function current() {
    const tabs = await chrome.tabs.query({ url: 'https://music.youtube.com/*' });
    for (const tab of tabs) {
      const song = await chrome.tabs.sendMessage(tab.id, 'metadata').catch(() => null);
      if (song?.title) return song;
    }
    return null;
  }
  current().then(reply, () => reply(null));
  return true;
});
