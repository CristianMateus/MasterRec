const form = document.querySelector('form');
form.onsubmit = async event => {
  event.preventDefault();
  const status = document.querySelector('[role=status]');
  const code = form.querySelector('input').value.trim();
  const music = code.startsWith('MR-MUSIC-');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const ok = await chrome.runtime.sendMessage({ code, tabId: tab.id });
    if (!ok) throw new Error();
    form.hidden = true;
    status.textContent = music ? 'Vinculada a Ahora suena. Puedes dejar esta pestaña en segundo plano.' : 'Vinculada. Ya puedes volver a Broadcast.';
  } catch {
    status.textContent = music ? 'Abre y recarga music.youtube.com en esta pestaña. Usa un código vigente de Ahora suena.' : 'No se pudo vincular. Copia un código nuevo desde Broadcast.';
  }
};
