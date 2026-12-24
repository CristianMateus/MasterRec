export function liveMonitor(request, receive, report, platform='tiktok') {
  const kick=platform==='kick';
  const el = id => document.querySelector((kick?'#kick-':'#live-') + id);
  const status = el('info'), code = el('code'), recent = el('recent');
  const send = (action, id) => request('tab-focus','POST',{action:kick && action==='chat'?'kick-chat':action,id,[platform]:true});
  let link, timer;
  function counters(data = {}) {
    if (kick) return;
    report(data);
    const text = 'Espectadores · ' + (data.viewers ?? 'sin dato') + '   |   Likes · ' + (data.likes ?? 'sin dato');
    if (el('stats').textContent !== text) el('stats').textContent = text;
  }
  function disconnect(reason = 'Desconectado') {
    clearTimeout(timer);
    if (link) void send('release',link.id).catch(() => {});
    link = null;
    counters();
    code.hidden = true;
    code.value = '';
    el('unlink').disabled = true;
    status.textContent = reason;
    recent.replaceChildren();
  }
  function show(text, target = recent) {
    const line = document.createElement('li');
    line.textContent = text;
    target.prepend(line);
    if (target === recent && recent.children.length > 20) recent.lastChild.remove();
  }
  async function poll(current) {
    const result = await send('chat',current.id).catch(() => null);
    if (link !== current) return;
    counters(result?.ok ? result.stats : undefined);
    if (!result) {
      if (++current.failures >= 5 || (!current.connected && Date.now() > current.expires)) return disconnect('Enlace perdido. Vuelve a vincular.');
      status.textContent = 'Recuperando conexión con Broadcast…';
    } else if (!result.ready) {
      if (current.connected || Date.now() > current.expires) return disconnect('Enlace perdido o vencido. Vuelve a vincular.');
    } else {
      current.connected = true;
      code.hidden = true;
      if (result.ok) {
        current.failures = 0;
        const batch = document.createDocumentFragment();
        for (const event of result.events) {
          const item = receive(event);
          if (!item) continue;
          current.count++;
          show(item.name + ' · ' + (item.follower ? 'Nuevo seguidor' : item.message), batch);
        }
        if (batch.childElementCount) {
          recent.prepend(batch);
          while (recent.children.length > 20) recent.lastChild.remove();
        }
        const label = 'Pestaña conectada · ' + current.count + ' eventos' + (!current.count ? ' · Esperando mensajes compatibles' : '');
        if (status.textContent !== label) status.textContent = label;
      } else {
        status.textContent = 'Sin respuesta de la pestaña…';
        if (++current.failures >= 3) return disconnect('Pestaña no disponible. Vuelve a vincular.');
      }
    }
    // One outstanding request. Drain full batches before returning to the normal cadence.
    timer = setTimeout(() => poll(current), result?.ok ? (result.events.length >= 12 ? 25 : 160) : 550);
  }
  el('pair').onclick = async () => {
    disconnect('Creando código…');
    el('pair').disabled = true;
    try {
      const {id,code:token} = await send('pair');
      if (!token) throw Error();
      link = {id,expires:Date.now()+90000,count:0,failures:0};
      code.hidden = el('unlink').disabled = false;
      code.value = (kick?'MR-KICK-':'MR-LIVE-') + location.port + '-' + token;
      code.select();
      status.textContent = 'Pega el código en la extensión antes de 90 s.';
      void navigator.clipboard?.writeText(code.value).catch(() => {});
      void poll(link);
    } catch { disconnect('No se pudo vincular. Reintenta.'); }
    finally { el('pair').disabled = false; }
  };
  el('unlink').onclick = () => disconnect();
  if (!kick) el('test').onclick = () => show('Ensayo local · ¡Hola, chat! (solo monitor)');
  window.addEventListener('pagehide', () => disconnect());
  return () => !!link?.connected;
}
