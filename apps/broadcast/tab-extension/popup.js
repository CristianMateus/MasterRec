const form = document.querySelector('form');
for (const button of document.querySelectorAll('[data-pick]')) button.onclick = async () => {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  const ok = tab && await chrome.tabs.sendMessage(tab.id,{pick:button.dataset.pick},{frameId:0}).catch(()=>false);
  if (ok) window.close();
  else document.querySelector('[role=status]').textContent = 'Vincula primero la pestaña de TikTok LIVE y espera la conexión.';
};
form.onsubmit = async event => {
  event.preventDefault();
  const status = document.querySelector('[role=status]');
  const code = form.querySelector('input').value.trim();
  const music = code.startsWith('MR-MUSIC-');
  const button = form.querySelector('button');
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = music ? 'Esperando al lector de YouTube Music…' : 'Vinculando…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const result = await chrome.runtime.sendMessage({ code, tabId: tab.id });
    if (result !== true) {
      const errors = {
        kick: 'Abre el chat emergente en kick.com/popout/canal/chat. Recarga la extensión y la pestaña, y espera a que aparezca el chat.',
        live: 'Abre www.tiktok.com/@usuario/live y recarga la pestaña. Comprueba el permiso de la extensión.',
        invalid: 'El código está incompleto o tiene otro formato. Cópialo de nuevo desde Broadcast.',
        reader: 'El lector no responde. En music.youtube.com, permite que la extensión lea este sitio y recarga la pestaña. El código no se ha usado.',
        expired: 'Código vencido, usado o desconocido. Copia uno nuevo desde Broadcast.',
        offline: 'No se pudo contactar con Broadcast. Comprueba que siga abierto y que la extensión tenga acceso a 127.0.0.1.'
      };
      status.textContent = errors[result] || 'Recarga la extensión MasterRec y vuelve a abrir este panel.';
      return;
    }
    form.hidden = true;
    status.textContent = music ? 'Vinculada a Ahora suena. Puedes dejar esta pestaña en segundo plano.' : 'Vinculada. Ya puedes volver a Broadcast.';
  } catch {
    status.textContent = 'No se pudo contactar con la extensión. Recárgala y vuelve a abrir este panel.';
  } finally { button.disabled = false; }
};
