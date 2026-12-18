export function liveMonitor(request, receive) {
  const el = id => document.querySelector('#live-' + id);
  const status = el('info'), code = el('code'), recent = el('recent');
  const send = (action, id) => request('tab-focus','POST',{action,id,tiktok:true});
  let link, timer;
  function disconnect(reason = 'Desconectado') {
    clearTimeout(timer);
    if (link) void send('release',link.id).catch(() => {});
    link = null;
    code.hidden = true;
    code.value = '';
    el('unlink').disabled = true;
    status.textContent = reason;
    recent.replaceChildren();
  }
  function show(text) {
    const line = document.createElement('li');
    line.textContent = text;
    recent.prepend(line);
    if (recent.children.length > 5) recent.lastChild.remove();
  }
  async function poll(current) {
    const result = await send('chat',current.id).catch(() => null);
    if (link !== current) return;
    if (!result?.ready) {
      if (current.connected || Date.now() > current.expires) return disconnect('Enlace perdido o vencido. Vuelve a vincular.');
    } else {
      current.connected = true;
      code.hidden = true;
      if (result.ok) {
        current.failures = 0;
        for (const event of result.events) {
          const item = receive(event);
          if (!item) continue;
          current.count++;
          show(item.name + ' · ' + (item.follower ? 'Nuevo seguidor' : item.message));
        }
        status.textContent = 'Pestaña conectada · ' + current.count + ' eventos' + (!current.count ? ' · Esperando mensajes compatibles' : '');
      } else {
        status.textContent = 'Sin respuesta de la pestaña…';
        if (++current.failures >= 3) return disconnect('Pestaña no disponible. Vuelve a vincular.');
      }
    }
    timer = setTimeout(() => poll(current), 550);
  }
  el('pair').onclick = async () => {
    disconnect('Creando código…');
    el('pair').disabled = true;
    try {
      const {id,code:token} = await send('pair');
      if (!token) throw Error();
      link = {id,expires:Date.now()+90000,count:0,failures:0};
      code.hidden = el('unlink').disabled = false;
      code.value = 'MR-LIVE-' + location.port + '-' + token;
      code.select();
      status.textContent = 'Pega el código en la extensión antes de 90 s.';
      void navigator.clipboard?.writeText(code.value).catch(() => {});
      void poll(link);
    } catch { disconnect('No se pudo vincular. Reintenta.'); }
    finally { el('pair').disabled = false; }
  };
  el('unlink').onclick = () => disconnect();
  el('test').onclick = () => show('Ensayo local · ¡Hola, chat! (solo monitor)');
  window.addEventListener('pagehide', () => disconnect());
  return () => !!link?.connected;
}
