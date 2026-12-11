const $ = selector => document.querySelector(selector);
const platforms = {
  youtube: ['YouTube', '▶'], twitch: ['Twitch', 'TW'], kick: ['Kick', 'K'],
  tiktok: ['TikTok', 'TT'], facebook: ['Facebook', 'f'], custom: ['Otro RTMP', '↗']
};

export function createStreamDestinations({ request, changed, remove }) {
  const dialog = $('#destinations-dialog');
  const form = $('#stream-destination-form');
  const status = $('#destination-status');
  const entries = new Map();
  let editing;
  let originalServer = '';
  let editorVersion = 0;

  function badge(entry) {
    const icon = document.createElement('span');
    icon.className = 'platform-icon';
    icon.dataset.platform = entry.platform;
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = (platforms[entry.platform] ?? platforms.custom)[1];
    return icon;
  }

  function editor(entry) {
    const version = ++editorVersion;
    editing = entry?.id;
    originalServer = '';
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = false;
    form.hidden = false;
    form.reset();
    $('#destination-name').value = entry?.name ?? '';
    $('#destination-platform').value = entry?.platform ?? 'youtube';
    $('#destination-server').required = !entry || Boolean(entry.serverLength);
    $('#destination-key').required = !entry;
    $('#destination-key').placeholder = entry ? 'Déjala vacía para conservar la clave guardada' : '';
    status.textContent = '';
    $('#destination-name').focus();
    if (!entry?.serverLength) return;
    submit.disabled = true;
    void request('destination/unprotect', 'POST', { value: entry.secret }).then(({ value }) => {
      if (version !== editorVersion) return;
      originalServer = value.slice(0, entry.serverLength);
      $('#destination-server').value = originalServer;
    }).catch(error => {
      if (version === editorVersion) status.textContent = error.message;
    }).finally(() => { if (version === editorVersion) submit.disabled = false; });
  }

  function refreshLibrary() {
    $('#destination-library').replaceChildren(...[...entries.values()].map(entry => {
      const item = document.createElement('div');
      item.className = 'saved-destination';
      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = entry.name;
      const platform = document.createElement('span');
      platform.textContent = platforms[entry.platform]?.[0] ?? platforms.custom[0];
      details.append(name, platform);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Editar';
      edit.setAttribute('aria-label', `Editar ${entry.name}`);
      edit.addEventListener('click', () => editor(entry));
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'Quitar';
      del.setAttribute('aria-label', `Quitar ${entry.name}`);
      del.addEventListener('click', () => {
        if (!confirm(`¿Quitar el destino «${entry.name}» y su clave guardada?`)) return;
        entries.delete(entry.id);
        if (editing === entry.id) { editorVersion++; editing = undefined; form.reset(); form.hidden = true; }
        remove(entry.id);
        refreshLibrary();
        changed();
      });
      item.append(badge(entry), details, edit, del);
      return item;
    }));
  }

  function open() {
    if (dialog.open) return;
    refreshLibrary();
    status.textContent = '';
    form.hidden = entries.size > 0;
    dialog.showModal();
    if (!entries.size) editor();
  }

  $('#stream-destinations').addEventListener('click', open);
  $('#new-destination').addEventListener('click', () => editor());
  $('#cancel-destination').addEventListener('click', () => { editorVersion++; form.reset(); form.hidden = true; status.textContent = ''; });
  dialog.addEventListener('close', () => { editorVersion++; form.reset(); editing = undefined; });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const previous = entries.get(editing);
    const name = $('#destination-name').value.trim();
    const platform = $('#destination-platform').value;
    const key = $('#destination-key').value.trim();
    const input = $('#destination-server').value.trim();
    const version = editorVersion;
    button.disabled = true;
    try {
      if (!name) throw new Error('Ponle un nombre al destino.');
      let serverLength = previous?.serverLength ?? 0;
      let secret = previous?.secret;
      if (key) {
        let server;
        try {
          const url = new URL(input);
          if (!['rtmp:', 'rtmps:'].includes(url.protocol) || !url.hostname || url.hash || url.search || url.username || url.password) throw new Error();
          server = url.href.replace(/\/+$/, '');
        } catch { throw new Error('Escribe la URL del servidor RTMP o RTMPS sin la clave.'); }
        const { value } = await request('destination/protect', 'POST', { value: `${server}/${key.replace(/^\/+/, '')}` });
        if (version !== editorVersion) return;
        secret = value;
        serverLength = server.length;
      } else if (!previous || input !== originalServer) throw new Error('Escribe la clave de transmisión para guardar este servidor.');
      const id = previous?.id ?? crypto.randomUUID();
      entries.set(id, { id, name, platform, serverLength, secret });
      form.reset();
      form.hidden = true;
      editing = undefined;
      status.textContent = `Guardado: ${name}.`;
      refreshLibrary();
      changed();
    } catch (error) { if (version === editorVersion) status.textContent = error.message; }
    finally { if (version === editorVersion) button.disabled = false; }
  });

  return {
    serialize: () => [...entries.values()],
    restore: list => { for (const entry of list ?? []) entries.set(entry.id, entry); },
    migrate(scenes) {
      const old = new Map();
      for (const scene of scenes) for (const [format, output] of Object.entries(scene.outputs)) {
        output.destinations ??= [];
        if (!output.destination) continue;
        const secret = output.destination;
        const id = old.get(secret) ?? crypto.randomUUID();
        if (!old.has(secret)) entries.set(id, { id, name: `${scene.name} · ${format === 'horizontal' ? 'Horizontal' : 'Vertical'}`,
          platform: 'custom', serverLength: 0, secret });
        old.set(secret, id);
        if (!output.destinations.includes(id)) output.destinations.push(id);
        delete output.destination;
      }
    },
    render(layout, output, locked) {
      if (!['stream', 'both'].includes(output.mode)) { layout.destinations.hidden = true; return; }
      layout.destinations.hidden = false;
      const items = layout.destinations.querySelector('.destination-toggles');
      items.replaceChildren(...[...entries.values()].map(entry => {
        const row = document.createElement('label');
        row.className = 'destination-toggle';
        const name = document.createElement('span');
        name.textContent = entry.name;
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.setAttribute('role', 'switch');
        toggle.checked = output.destinations.includes(entry.id);
        toggle.disabled = locked;
        toggle.addEventListener('change', () => {
          output.destinations = toggle.checked ? [...output.destinations, entry.id] : output.destinations.filter(id => id !== entry.id);
          changed(false);
        });
        row.append(badge(entry), name, toggle);
        return row;
      }));
      const openButton = layout.destinations.querySelector('button');
      openButton.textContent = entries.size ? 'Administrar destinos' : '+ Configurar destino';
      openButton.onclick = open;
    },
    async resolve(ids) {
      const selected = ids.map(id => entries.get(id)).filter(Boolean);
      if (!selected.length) throw new Error('Activa al menos un destino de transmisión.');
      return Promise.all(selected.map(async entry => {
        try {
          const { value } = await request('destination/unprotect', 'POST', { value: entry.secret });
          return { url: value, name: entry.name };
        } catch { throw new Error(`No se pudo recuperar la clave de «${entry.name}». Revísala en Destinos de transmisión.`); }
      }));
    }
  };
}
