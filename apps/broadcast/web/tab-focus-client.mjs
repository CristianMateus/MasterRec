// Links belong to a live capture, never to the project or the recording.
export function tabFocusClient(request, button, refresh) {
  const links = new Map();
  window.addEventListener('pagehide', () => {
    for (const key of links.keys()) release(key);
  });
  const send = (action, id) => request('tab-focus', 'POST', { action, id });
  function release(key) {
    const id = links.get(key);
    links.delete(key);
    if (id) void send('release', id).catch(() => {});
  }
  async function pair(key, track) {
    const { id, code } = await send('pair');
    if (!code) throw new Error('No se pudo crear el código de vinculación.');
    const dialog = document.createElement('dialog');
    dialog.className = 'tab-pair';
    dialog.innerHTML = `
      <h2>Traer pestaña al frente</h2>
      <p>En el navegador de los videos abre <code>edge://extensions</code> o <code>chrome://extensions</code>. Activa el modo de desarrollador y carga una vez la carpeta <code>apps/broadcast/tab-extension</code> como extensión sin empaquetar.</p>
      <p>Deja la ventana en el monitor derecho. En la misma pestaña que compartiste, abre la extensión y pega este código antes de 90 segundos.</p>
      <input aria-label="Código de vinculación" readonly>
      <p role="status">Esperando a la extensión…</p>`;
    const input = dialog.querySelector('input');
    input.value = 'MR-' + location.port + '-' + code;
    const status = dialog.querySelector('[role=status]');
    dialog.append(button('Copiar código', async () => {
      input.select();
      await navigator.clipboard.writeText(input.value);
      status.textContent = 'Código copiado. Abre la extensión en la pestaña elegida.';
    }), button('Cancelar', () => dialog.close()));
    document.body.append(dialog);
    let linked = false;
    const onEnd = () => dialog.close();
    track.addEventListener('ended', onEnd);
    const expires = Date.now() + 90000;
    async function check() {
      if (!dialog.open) return;
      if (Date.now() >= expires) {
        status.textContent = 'Código vencido. Cierra este cuadro y vuelve a vincular.';
        return;
      }
      const result = await send('status', id).catch(() => null);
      if (!dialog.open || track.readyState !== 'live') return;
      if (result?.ready) {
        release(key);
        links.set(key, id);
        linked = true;
        dialog.close();
        refresh();
      } else setTimeout(check, 650);
    }
    dialog.onclose = () => {
      track.removeEventListener('ended', onEnd);
      if (!linked) void send('release', id).catch(() => {});
      dialog.remove();
    };
    dialog.showModal();
    input.select();
    void check();
  }
  async function focus(key) {
    const id = links.get(key);
    if (!id) return;
    const result = await send('focus', id).catch(() => null);
    if (!result?.ok || links.get(key) !== id) {
      throw new Error('No se pudo enfocar la pestaña. Revisa la extensión o desvincula la pestaña en Multimedia.');
    }
  }
  function controls(row, key, stream) {
    if (!stream) return;
    if (links.has(key)) {
      row.append(button('Ir a pestaña', () => focus(key)), button('Desvincular', () => { release(key); refresh(); }));
    } else {
      row.append(button('Vincular pestaña', () => pair(key, stream.getVideoTracks()[0])));
    }
  }
  return { release, controls, focus, linked: key => links.has(key) };
}
