const form = document.querySelector('form');
form.onsubmit = async event => {
  event.preventDefault();
  const status = document.querySelector('[role=status]');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const code = form.querySelector('input').value.trim();
    const ok = await chrome.runtime.sendMessage({ code, tabId: tab.id });
    if (!ok) throw new Error();
    form.hidden = true;
    status.textContent = 'Vinculada. Ya puedes volver a Broadcast.';
  } catch {
    status.textContent = 'No se pudo vincular. Copia un código nuevo desde Broadcast.';
  }
};
