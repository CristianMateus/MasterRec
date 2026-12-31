// Opening a page is always an operator action. Only polling confirms a connection.
export function readerButtons(prefix, send) {
  const button = document.getElementById(prefix+'-connect');
  const copy = document.getElementById(prefix+'-address');
  const note = document.getElementById(prefix+'-opening');
  let active, waiting, cooldown;
  function update(link, canOpen = false) {
    const next = link?.binding && link.id ? link : null;
    if (next === active && waiting === canOpen) return;
    active = next;
    waiting = canOpen;
    clearTimeout(cooldown);
    note.textContent = '';
    copy.hidden = !active;
    button.disabled = !active || !waiting;
    button.title = !active ? 'Vincula primero con un código' :
      waiting ? 'Abrir ' + active.binding.room + ' y esperar a la extensión' : 'El lector ya está en contacto';
  }
  button.onclick = async () => {
    const link = active;
    if (!link || !waiting || button.disabled) return;
    button.disabled = true;
    note.textContent = 'Abriendo la página vinculada…';
    const result = await send('open',link.id).catch(()=>null);
    if (link !== active || !waiting) return;
    if (result?.url) window.open(result.url,'_blank','noopener,noreferrer');
    const pending = result?.url || result?.opened || result?.pending;
    note.textContent = pending ? 'Esperando a la extensión. Si usas otro perfil, copia el enlace y ábrelo allí.' :
      'No se pudo abrir la página. Prueba a copiar el enlace.';
    cooldown = setTimeout(()=>{ button.disabled = false; },pending ? 10000 : 1000);
  };
  copy.onclick = async () => {
    const link = active;
    if (!link) return;
    const result = await send('address',link.id).catch(()=>null);
    if (link !== active) return;
    if (!result?.url) {
      note.textContent = 'Enlace no disponible.';
      return;
    }
    try {
      await navigator.clipboard.writeText(result.url);
      if (link === active) note.textContent = 'Enlace copiado.';
    } catch {
      if (link === active) note.textContent = result.url;
    }
  };
  return update;
}

export function liveMonitor(request, receive, report, platform='tiktok') {
  const kick=platform==='kick';
  const el = id => document.querySelector((kick?'#kick-':'#live-') + id);
  const status = el('info'), code = el('code'), recent = el('recent');
  const send = (action, id) => request('tab-focus','POST',{action:kick && action==='chat'?'kick-chat':action,id,[platform]:true});
  const buttons = readerButtons(kick?'kick':'live',send);
  const savedLink = 'masterrec.' + platform + '.link';
  const service = kick ? 'Kick' : 'TikTok';
  let link, timer;
  function saved() {
    try { return JSON.parse(localStorage.getItem(savedLink)); } catch { return; }
  }
  function waitForLive(current) {
    if (current.waiting) {
      timer = setTimeout(()=>poll(current),1500);
      return;
    }
    current.waiting = true;
    buttons(current,true);
    current.connected = false;
    current.retrySince = null;
    code.hidden = true;
    code.value = '';
    counters();
    status.textContent = 'Vínculo guardado · abre ' + (kick ? 'el chat emergente de Kick de ' + current.binding.room.slice(5) : 'TikTok ' + current.binding.room.slice(1,-5)) + ' en el navegador vinculado.';
    timer = setTimeout(()=>poll(current),1500);
  }
  async function restore(current) {
    current.waiting = false;
    buttons(null);
    status.textContent = 'Recuperando vínculo de ' + service + '…';
    const result = await request('tab-focus','POST',{action:'restore',[platform]:true,binding:current.binding}).catch(()=>null);
    if (link !== current) {
      if (result?.id) void send('release',result.id).catch(()=>{});
      return;
    }
    if (!result) {
      timer = setTimeout(()=>restore(current),2500);
      return;
    }
    if (!result.id) return disconnect('Vínculo no válido. Copia un nuevo código.',true);
    current.id = result.id;
    waitForLive(current);
  }
  function counters(data = {}) {
    if (kick) return;
    report(data);
    const label = metric => data[metric] ?? (data[metric + 'Estimate'] !== undefined
      ? '≈' + data[metric + 'Estimate'] + ' (estimación)' : 'sin dato');
    const text = 'Espectadores · ' + label('viewers') + '   |   Likes · ' + label('likes');
    if (el('stats').textContent !== text) el('stats').textContent = text;
  }
  function disconnect(reason = 'Desconectado', forget = false) {
    clearTimeout(timer);
    if (forget) {
      try { localStorage.removeItem(savedLink); } catch { /* Storage may be disabled. */ }
    }
    if (link?.id) void send('release',link.id).catch(() => {});
    link = null;
    buttons(null);
    counters();
    code.hidden = true;
    code.value = '';
    el('unlink').disabled = true;
    status.textContent = reason;
    recent.replaceChildren();
    if (!kick) el('activity').textContent = '';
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
    if (result?.revoked) return disconnect('Cambió el canal. Vuelve a vincular.',true);
    if (result?.binding && !current.binding) {
      current.binding = result.binding;
      code.value = '';
      try { localStorage.setItem(savedLink, JSON.stringify(current.binding)); } catch { current.temporary = true; }
    }
    if (current.binding && result?.waiting) return waitForLive(current);
    current.waiting = false;
    buttons(current);
    if (current.binding && result && !result.ready) return restore(current);
    counters(result?.ok ? result.stats : undefined);
    if ((current.binding || current.connected || result?.ready) && (!result || (result.ready && !result.ok))) {
      current.connected = true;
      code.hidden = true;
      current.retrySince ??= Date.now();
      if (Date.now()-current.retrySince >= 40000) {
        if (current.binding) return restore(current);
        return disconnect(service + ' no responde. Vuelve a vincular.');
      }
      status.textContent = 'Reconectando ' + service + '… Mantén abierta la pestaña del chat.';
      // The local server paces requests while a browser tab is linked.
      if (result) void poll(current);
      else timer = setTimeout(()=>poll(current), 750);
      return;
    }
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
        current.retrySince = null;
        const batch = document.createDocumentFragment();
        for (const event of result.events) {
          const item = receive(event);
          if (!item) continue;
          current.count++;
          if (item.follower) current.followers = (current.followers ?? 0) + 1;
          else if (!item.join) current.comments = (current.comments ?? 0) + 1;
          current.lastEvent = Date.now();
          show(item.name + ' · ' + (item.follower ? 'Nuevo seguidor' : item.join ? 'Se unió al LIVE' : item.message), batch);
        }
        if (batch.childElementCount) {
          recent.prepend(batch);
          while (recent.children.length > 20) recent.lastChild.remove();
        }
        const persistence = current.temporary ? ' · solo esta sesión' : current.binding ? ' · vínculo guardado' : '';
        const label = 'Pestaña conectada' + (result.background ? ' en segundo plano' : '') + ' · ' + current.count + ' eventos' + persistence + (!current.count ? ' · Esperando mensajes compatibles' : '');
        if (status.textContent !== label) status.textContent = label;
        if (!kick) {
          const summary = 'Comentarios · ' + (current.comments ?? 0) + ' | Seguidores · ' + (current.followers ?? 0) +
            (current.lastEvent ? ' | Último evento · ' + new Date(current.lastEvent).toLocaleTimeString() :
              ' | Si el chat ya se mueve, revisa el acceso al sitio, actualiza la pestaña y deja el chat al final.');
          if (el('activity').textContent !== summary) el('activity').textContent = summary;
        }
      } else {
        status.textContent = 'Sin respuesta de la pestaña…';
        if (++current.failures >= 3) return disconnect('Pestaña no disponible. Vuelve a vincular.');
      }
    }
    // Let the local response trigger the next read even when Chromium delays page timers.
    if (result?.ok) void poll(current);
    else timer = setTimeout(() => poll(current), 550);
  }
  el('pair').onclick = async () => {
    disconnect('Creando código…',true);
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
  el('unlink').onclick = () => disconnect('Desconectado',true);
  const binding = saved();
  if (binding) {
    el('unlink').disabled = false;
    link = {binding, count:0, failures:0};
    void restore(link);
  }
  if (!kick) el('test').onclick = () => show('Ensayo local · ¡Hola, chat! (solo monitor)');
  window.addEventListener('storage',event=>{
    if ((event.key === savedLink || event.key === null) && link?.binding && saved()?.id !== link.binding.id)
      disconnect('Vínculo cambiado en otra ventana.');
  });
  window.addEventListener('pagehide', () => disconnect());
  return () => !!link?.connected;
}
