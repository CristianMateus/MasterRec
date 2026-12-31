import { confirmAction } from './dialogs.mjs';
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const subtitle = item => [item.artist, item.fan && 'Pidió ' + item.fan].filter(Boolean).join('  ·  ');

function parseRequest(item) {
  if (!['tiktok','kick'].includes(item?.type) || item.follower || item.join || typeof item.message !== 'string') return;
  const text = item.message.normalize('NFC').replace(/[\u200b\u200e\u200f\u2060\ufeff]/gu, '').trim().replace(/^／/u, '/');
  const prefix = /^(?:\/\s*m[uú]sica?|\/\s*canci[oó]n|-?m[uú]sica\s*[:-]\s*canci[oó]n)\s*[:：]/iu.exec(text);
  if (!prefix) {
    if (/^\/\s*(?:m[uú]sica?|canci[oó]n)(?:\s|$)/iu.test(text)) return 'faltan los dos puntos';
    return;
  }
  const value = text.slice(prefix[0].length).trim();
  const quoted = /^(?:"([^"]+)"|“([^”]+)”)$/u.exec(value);
  // A recognized but invalid command still belongs to the queue, never to automatic speech.
  if (!quoted && (!text.startsWith('/') || /["“”]/u.test(value))) return 'comillas incorrectas';
  const title = (quoted?.[1] ?? quoted?.[2] ?? value).replace(/\s+/gu,' ').trim();
  const fan = clean(item.name,50);
  if (!fan) return 'falta el nombre';
  if (!title.replace(/\p{Cf}/gu,'').trim()) return 'título vacío';
  if (title.length > 120) return 'título de más de 120 caracteres';
  return { title, artist:'', fan };
}

export function musicCommand(item) {
  const result = parseRequest(item);
  return typeof result === 'string' ? null : result;
}

export function chatRequest(item) {
  return musicCommand(item) ?? undefined;
}

export function readRequests(data) {
  if (!Array.isArray(data)) return [];
  return data.map(item => ({
    title: clean(item?.title, 120), artist: clean(item?.artist, 80), fan: clean(item?.fan, 50)
  })).filter(item => item.title);
}

export function createSongRequests(panel, save, musicRequest) {
  const placement = panel.querySelector('#request-placement');
  const review = panel.querySelector('#request-review');
  const reviewTitle = panel.querySelector('#request-review-title');
  const query = panel.querySelector('#request-query');
  const search = panel.querySelector('#request-search');
  const cancel = panel.querySelector('#request-cancel');
  const result = panel.querySelector('#request-result');
  const matches = panel.querySelector('#request-matches');
  let reviewing, adding = false, revision = 0;
  let publicItems = [];
  const key = value => (value || '').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
  const sameTrack = (a,b) => key(a.title) === key(b.title) && key(a.artist) === key(b.artist);
  const approvedFor = song => publicItems.find(item => item.confirmed && sameTrack(item,song));
  let onAir;
  const errors = {
    offline:'Vincula la pestaña de YouTube Music en Ahora suena. No necesitas añadir una fuente.',
    busy:'Hay otra operación en curso. Espera unos segundos.',
    stale:'La selección caducó o cambió la pestaña. Vuelve a buscar.',
    empty:'Sin coincidencias. Prueba con el título y el artista.',
    noInput:'No encuentro el buscador. Abre la búsqueda en YouTube Music y pulsa Buscar de nuevo.',
    changed:'El texto del buscador cambió. Comprueba el título y vuelve a buscar.',
    search:'YouTube Music no abrió los resultados. Busca este texto en la pestaña vinculada y pulsa Buscar aquí para leerlos.',
    noPlay:'No se encontró el botón Reproducir de esa versión. El pedido sigue pendiente.',
    startUnconfirmed:'No se pudo confirmar el inicio. Revisa si YouTube Music necesita que pulses Reproducir.',
    queue:'Abre la cola de YouTube Music y vuelve a buscar.',
    duplicate:'La pista ya figura en YouTube Music. No se añadió otra vez.',
    trigger:'No se encontró el botón de opciones de esta versión. Prueba otra coincidencia.',
    openMenu:'Cierra el menú abierto en YouTube Music y vuelve a elegir la canción.',
    noPopup:'No se detectó el texto de las opciones en YouTube Music. No se hizo clic.',
    isolated:'Se encontró una opción fuera de un menú identificable. No se hizo clic.',
    ambiguous:'Aparecen varias opciones iguales. Cierra los menús de YouTube Music y vuelve a elegir.',
    clickIgnored:'Se pulsó la opción, pero el menú sigue abierto. Comprueba la cola antes de reintentar.',
    unconfirmed:'Se pulsó la opción y el menú se cerró. No se pudo verificar la canción en la cola.',
    position:'La canción está en la cola, pero no figura como siguiente. Comprueba el orden antes de reintentar.',
    menu:'El menú se abrió, pero no se encontró la acción elegida. Comprueba qué opciones ofrece YouTube Music.',
    unsupported:'Actualiza la extensión MasterRec y recarga YouTube Music.'
  };
  function closeReview() {
    revision++;
    reviewing = undefined;
    review.hidden = true;
    matches.replaceChildren();
  }
  function openReview(item) {
    if (adding) return;
    reviewing = item;
    review.hidden = false;
    search.disabled = false;
    reviewTitle.textContent = 'Pendiente · ' + item.title + ' · ' + item.fan;
    query.value = item.title;
    review.scrollIntoView({block:'nearest'});
    void lookup();
  }
  async function lookup() {
    const term = query.value.trim();
    if (!reviewing || adding || !term) return;
    const version = ++revision;
    matches.replaceChildren();
    search.disabled = true;
    result.textContent = 'Buscando en YouTube Music…';
    const response = await musicRequest({query:term}).catch(()=>null);
    if (version !== revision) return;
    search.disabled = false;
    const options = response?.matches;
    if (!options?.length) {
      result.textContent = errors[response?.error] || 'Sin respuesta. Revisa el vínculo y la versión de la extensión.';
      return;
    }
    if (options.length === 1 && term === reviewing.title) return enqueue(options[0]);
    result.textContent = 'Elige la versión que quieres añadir a la cola.';
    for (const option of options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = [option.title,option.detail || option.artist].filter(Boolean).join(' · ');
      button.onclick = () => { if (revision === version) void enqueue(option); };
      matches.append(button);
    }
  }
  async function enqueue(option) {
    const item = reviewing;
    if (adding || !items.includes(item)) return;
    adding = true;
    placement.disabled = query.disabled = cancel.disabled = search.disabled = true;
    matches.replaceChildren();
    result.textContent = 'Esperando confirmación de YouTube Music…';
    const response = await musicRequest({choice:option.choice,next:placement.value === 'next'}).catch(()=>null);
    adding = false;
    placement.disabled = query.disabled = cancel.disabled = search.disabled = false;
    if (!response?.added) {
      result.textContent = errors[response?.error] || 'Sin confirmación. Comprueba la cola de YouTube Music antes de reintentar.';
      return;
    }
    if (!items.includes(item)) return closeReview();
    const approved = {title:option.title,artist:option.artist,fan:item.fan,confirmed:true};
    items.splice(items.indexOf(item),1);
    if (response.started) onAir = approved;
    else items.splice(placement.value === 'next' ? Number(playing) : publicItems.length,0,approved);
    previous = undefined;
    closeReview();
    // Play next was verified against the physical queue. Discard the earlier recommendation until the fresh read.
    if (!response.started && placement.value === 'next' && upcoming.length && !sameTrack(approved,upcoming[0])) upcoming = [];
    diagnostic = (response.started ? 'Ahora suena · ' : 'Confirmada en YouTube Music · ') + approved.title;
    render();
    save();
  }
  search.onclick = lookup;
  query.oninput = () => {
    revision++;
    matches.replaceChildren();
    result.textContent = '';
    search.disabled = !query.value.trim();
  };
  query.onkeydown = event => {
    if (event.key === 'Enter') { event.preventDefault(); void lookup(); }
  };
  cancel.onclick = closeReview;

  const form = panel.querySelector('#request-form');
  const title = form.querySelector('#request-title');
  const list = panel.querySelector('#request-list');
  const preview = panel.querySelector('#request-upcoming');
  const undo = panel.querySelector('#request-undo');
  const content = panel.querySelector('#song-content');
  const chat = panel.querySelector('#request-chat');
  const chatStatus = panel.querySelector('#request-chat-status');
  chat.onchange = () => {
    updateStatus();
    save();
  };
  let received = 0, diagnostic = '';
  function updateStatus() {
    panel.querySelector('#request-count').textContent = items.length;
    chatStatus.textContent = (chat.checked ? 'Peticiones abiertas' : 'Peticiones por chat en pausa') +
      ' · ' + items.length + ' en la cola · ' + (items.length-publicItems.length) + (items.length-publicItems.length === 1 ? ' pendiente' : ' pendientes') + (diagnostic ? ' · ' + diagnostic : '');
  }
  const help = panel.querySelector('#request-help');
  const next = document.querySelector('#song-next');
  let upcoming = [];
  let cached, approved = [], updated = 0;
  function refreshQueue() {
    cached = undefined;
    const remaining = publicItems.filter(item => item.confirmed);
    approved = [];
    for (const track of upcoming) {
      const index = remaining.findIndex(item => sameTrack(item,track));
      if (index >= 0) approved.push(...remaining.splice(index,1));
    }
    approved.push(...remaining);
    const first = upcoming[0];
    next.hidden = !first;
    next.textContent = first ? ['Sigue',first.title,first.artist].filter(Boolean).join(' · ') : '';
    renderPreview();
  }
  content.onchange = () => { refreshQueue(); save(); };
  function displayLines(song, count, caption) {
    if (cached && cached.title === song.title && cached.artist === song.artist &&
        cached.count === count && cached.caption === caption) return cached.lines;
    const lines = [];
    const mode = content.value;
    let remaining = count;
    function append(item, label, fan) {
      lines.push([label, item.title, fan ? 'Pidió ' + fan : item.artist].filter(Boolean).join(' · '));
    }
    if (mode === 'both' && upcoming.length) append(upcoming[0], 'Sigue', approvedFor(upcoming[0])?.fan);
    if (mode === 'youtube') {
      for (const item of upcoming.slice(0,count)) append(item, caption.trim() || 'Sigue', approvedFor(item)?.fan);
    } else if (mode !== 'none') {
      for (const item of approved) {
        if (!remaining) break;
        if (sameTrack(song,item) || (mode === 'both' && upcoming.length && sameTrack(item,upcoming[0]))) continue;
        append(item,caption.trim() || 'Petición',item.fan);
        remaining--;
      }
    }
    cached = {title:song.title, artist:song.artist, count, caption, lines};
    return lines;
  }
  function playback(song) {
    if (!song) return;
    if (onAir && sameTrack(onAir,song)) return onAir.fan;
    onAir = undefined;
    const item = approvedFor(song);
    if (!item) return;
    onAir = item;
    // A prior undo must not put a played request back into either widget.
    if (items[0] === item) playing = false;
    items.splice(items.indexOf(item),1);
    if (previous) {
      if (previous.items[0] === item) previous.playing = false;
      previous.items = previous.items.filter(entry => entry !== item);
    }
    diagnostic = 'Ahora suena · ' + item.title;
    updated = performance.now();
    render();
    save();
    return item.fan;
  }
  let items = [];
  let playing = false;
  let previous;

  function change(operation) {
    previous = { items: items.slice(), playing };
    operation();
    updated = performance.now();
    render();
    save();
  }

  function render() {
    publicItems = items.filter(item => !item.pending);
    refreshQueue();
    if (reviewing && !items.includes(reviewing)) closeReview();
    updateStatus();
    undo.hidden = !previous;
    list.replaceChildren(...items.map(requestRow));
  }

  function renderPreview() {
    help.hidden = preview.hidden = content.value !== 'youtube' && content.value !== 'both';
    if (!preview.hidden) {
      help.textContent = upcoming.length ? 'Incluye las recomendaciones de YouTube Music.' :
        'Sin próximas canciones. Vincula Ahora suena y abre la cola de YouTube Music durante la reproducción.';
      preview.replaceChildren(...upcoming.map(item => {
        const row = document.createElement('li');
        row.textContent = [item.title, item.artist].filter(Boolean).join(' · ');
        row.title = row.textContent;
        return row;
      }));
    }
  }

  function requestRow(item, index) {
    const row = document.createElement('li');
    const active = playing && index === 0;
    row.classList.toggle('playing', active);
    const label = document.createElement('span');
    label.title = label.textContent = (active ? 'Suena · ' : '') + [item.title, subtitle(item)].filter(Boolean).join(' · ');
    row.append(label);
    const actions = document.createElement('div');
    function button(label, operation, disabled = false, hint = label) {
      const control = document.createElement('button');
      control.type = 'button';
      control.textContent = label;
      control.title = hint;
      control.setAttribute('aria-label', hint + ' · ' + item.title);
      control.disabled = disabled;
      control.onclick = async () => {
        if (label==='Quitar' && !await confirmAction('¿Quitar «'+item.title+'» de la cola?')) return;
        if (items[index] !== item) return;
        if (item.pending) operation();
        else change(operation);
      };
      actions.append(control);
    }
    if (item.pending) {
      row.classList.add('pending');
      button('Aprobar', () => openReview(item));
      button('Rechazar', () => {
        if (adding && reviewing === item) return;
        change(() => items.splice(index,1));
      });
      const badge = document.createElement('small');
      badge.textContent = 'Pendiente';
      actions.append(badge);
      row.append(actions);
      return row;
    }
    const move = to => items.splice(to, 0, ...items.splice(index, 1));
    button('↑', () => move(index - 1), index <= Number(playing), 'Subir');
    button('↓', () => move(index + 1), active || index === publicItems.length - 1, 'Bajar');
    if (!playing) button('Suena', () => {
      move(0);
      playing = true;
      list.scrollTop = 0;
    }, false, 'Marcar como actual');
    button(active ? 'Terminada' : 'Quitar', () => {
      items.splice(index, 1);
      if (active) playing = false;
    });
    row.append(actions);
    return row;
  }

  form.onsubmit = event => {
    event.preventDefault();
    const [entry] = readRequests([{ title: title.value, artist: form.elements.artist.value, fan: form.elements.fan.value }]);
    if (!entry) return;
    if (event.submitter?.id === 'request-local') {
      const term = [entry.title,entry.artist].filter(Boolean).join(' ');
      if (term.length > 120) {
        diagnostic = 'Para buscar, acorta el título y el artista a 120 caracteres en total.';
        updateStatus();
        return;
      }
      diagnostic = 'Petición local · pendiente de aprobación';
      change(() => items.push({title:term, artist:'', fan:entry.fan || 'Local', pending:true}));
      list.scrollTop = list.scrollHeight;
    } else change(() => items.splice(publicItems.length,0,entry));
    form.reset();
    title.focus();
  };
  undo.onclick = () => {
    if (!previous || adding) return;
    ({ items, playing } = previous);
    updated = performance.now();
    previous = undefined;
    render();
    save();
  };
  return {
    get chatEnabled() { return chat.checked; },
    playback,
    displayLines,
    receive(item, rejected) {
      const entry = parseRequest(item);
      if (entry === undefined) return false;
      const reason = rejected || (!chat.checked ? 'recepción en pausa' : typeof entry === 'string' ? entry : '');
      const platform = item.type === 'kick' ? 'Kick' : 'TikTok';
      diagnostic = 'Recibida #' + ++received + ' · ' + platform + (item.origin ? ' · ' + item.origin : '') +
        (reason ? ' · rechazada · ' + reason : ' · aceptada · pendiente de aprobación');
      if (!reason) {
        // Incoming requests must not reset the linked queue or undo a moderator's edit.
        entry.pending = true;
        items.push(entry);
        previous?.items.push(entry);
        list.append(requestRow(entry,items.length-1));
        if (panel.open) list.scrollTop = list.scrollHeight;
        save();
      }
      updateStatus();
      return true;
    },
    setUpcoming(data) {
      const songs = readRequests(Array.isArray(data) ? data.slice(0,10) : []);
      if (JSON.stringify(songs) === JSON.stringify(upcoming)) return;
      upcoming = songs;
      if (content.value === 'youtube') updated = performance.now();
      refreshQueue();
      preview.scrollTop = 0;
    },
    serialize: () => items,
    restore(data, chatEnabled = true) {
      chat.checked = chatEnabled !== false;
      items = Array.isArray(data) ? data.flatMap(raw => {
        const [entry] = readRequests([raw]);
        if (!entry) return [];
        if (raw.pending === true) entry.pending = true;
        else if (raw.confirmed === true) entry.confirmed = true;
        return [entry];
      }).sort((a,b)=>Number(!!a.pending)-Number(!!b.pending)) : [];
      onAir = undefined;
      updated = performance.now();
      playing = false;
      previous = undefined;
      render();
    },
    draw(ctx, x, y, w, h, clock) {
      const elapsed = Math.max(0, clock - updated);
      drawRequests(ctx, x, y, w, h, publicItems, playing, elapsed, false);
    }
  };
}

export function drawRequests(ctx, x, y, w, h, items, playing, elapsed = 0, linked = true) {
  if (!items.length || w <= 0 || h <= 0) return;
  const rows = Math.min(3, items.length);
  const cycle = items.length - 1;
  const offset = items.length > 3 ? Math.floor(elapsed / 6000) % cycle : 0;
  const t = items.length > 3 ? Math.max(0, (elapsed % 6000 - 5500) / 500) : 0;
  const shift = 56 * t * t * (3 - 2 * t);
  const scale = Math.min(w / 420, h / 228);
  const width = w / scale;
  const height = 60 + 56 * rows;
  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, 18);
    ctx.fillStyle = 'rgba(12,16,24,.95)';
    ctx.fill();
    ctx.fillStyle = '#ff7189';
    ctx.font = 'bold 16px system-ui';
    ctx.fillText(linked ? 'A CONTINUACIÓN' : 'PETICIONES MUSICALES', 18, 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e0e6f4';
    ctx.fillText(items.length > rows ? '+' + (items.length - rows) + ' más' : items.length + ' en lista', width - 18, 27);
    ctx.textAlign = 'left';
    for (let i = 0; i < rows + Number(shift > 0); i++) {
      if (i === 1 && shift > 0) {
        ctx.beginPath();
        ctx.rect(0, 106, width, 112);
        ctx.clip();
      }
      const top = 50 + i * 56 - (i ? shift : 0);
      const active = playing && i === 0;
      const index = i === 0 ? 0 : 1 + (i - 1 + offset) % cycle;
      const detail = subtitle(items[index]);
      ctx.fillStyle = '#ffffff20';
      ctx.fillRect(18, top, width - 36, 1);
      ctx.fillStyle = '#ff7189';
      ctx.font = 'bold 18px system-ui';
      ctx.fillText(active ? '▶' : String(index + 1 - Number(playing)).padStart(2, '0'), 18, top + 28);
      ctx.fillStyle = active ? '#ff94a6' : '#fff';
      ctx.font = 'bold 20px system-ui';
      ctx.fillText(items[index].title, 56, top + (detail ? 18 : 28), width - 74);
      if (detail) {
        ctx.font = '15px system-ui';
        ctx.fillStyle = '#c6cbd7';
        ctx.fillText(detail, 56, top + 40, width - 74);
      }
    }
  } finally { ctx.restore(); }
}
