// Exercise the retained extension adapter without exposing it in the operator UI.
export function useLegacyTikTok(page) {
  return page.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      const source = document.querySelector('#live-source');
      if (source) source.value = 'extension';
    });
  });
}
