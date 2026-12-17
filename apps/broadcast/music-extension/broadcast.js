if (location.origin === 'http://127.0.0.1:4790' && location.pathname === '/' && document.querySelector('#song-auto')) {
  document.addEventListener('masterrec-song-request', async () => {
    if (!document.querySelector('#song-auto')?.checked) return;
    try {
      const song = await chrome.runtime.sendMessage('now-playing');
      document.dispatchEvent(new CustomEvent('masterrec-song-result', { detail: JSON.stringify(song) }));
    } catch { /* Broadcast clears stale metadata if the extension is disabled. */ }
  });
}
