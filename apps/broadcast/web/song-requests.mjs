import { confirmAction } from './dialogs.mjs';
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const subtitle = item => [item.artist, item.fan && 'Pidió ' + item.fan].filter(Boolean).join('  ·  ');

export function chatRequest(item) {
  if (!['tiktok','kick'].includes(item?.type) || item.follower || item.join || typeof item.message !== 'string') return;
  const match = /^-m[uú]sica\s*:\s*canci[oó]n\s*:\s*(?:"([^"]+)"|“([^”]+)”)$/iu.exec(item.message.trim());
  if (!match) return;
  const title = (match[1] ?? match[2]).replace(/\s+/gu,' ').trim();
  const fan = clean(item.name,50);
  if (!fan || !title.replace(/\p{Cf}/gu,'').trim() || title.length > 120) return;
  return { title, artist:'', fan };
}

export function readRequests(data) {
  if (!Array.isArray(data)) return [];
  return data.map(item => ({
    title: clean(item?.title, 120), artist: clean(item?.artist, 80), fan: clean(item?.fan, 50)
  })).filter(item => item.title);
}

export function createSongRequests(panel, save) {
  const form = panel.querySelector('form');
  const title = form.querySelector('#request-title');
  const list = panel.querySelector('ol');
  const undo = panel.querySelector('#request-undo');
  const auto = panel.querySelector('#request-auto');
  const chat = panel.querySelector('#request-chat');
  const chatStatus = panel.querySelector('#request-chat-status');
  chat.onchange = () => {
    updateStatus();
    save();
  };
  function updateStatus() {
    chatStatus.textContent = (chat.checked ? 'Peticiones abiertas' : 'Peticiones por chat en pausa') +
      (auto.checked ? ' · ' + items.length + ' en la cola de peticiones. Desmarca YouTube Music para verlas.' : '');
  }
  const help = panel.querySelector('#request-help');
  const next = document.querySelector('#song-next');
  let upcoming = [];
  let updated = 0;
  auto.checked = false;
  auto.onchange = () => {
    updated = performance.now();
    render();
    list.scrollTop = 0;
  };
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
    updateStatus();
    const linked = auto.checked;
    list.classList.toggle('linked', linked);
    panel.querySelector('#request-count').textContent = linked ? upcoming.length : items.length;
    undo.hidden = linked || !previous;
    form.hidden = panel.querySelector('#request-manual').hidden = linked;
    help.hidden = !linked;
    if (linked) {
      help.textContent = upcoming.length ? 'La próxima queda fija. Si hay más de tres, las demás suben cada 6 s.' :
        'Sin próximas canciones. Vincula Ahora suena y abre la cola de YouTube Music durante la reproducción.';
      list.replaceChildren(...upcoming.map(item => {
        const row = document.createElement('li');
        row.textContent = [item.title, item.artist].filter(Boolean).join(' · ');
        row.title = row.textContent;
        return row;
      }));
      return;
    }
    list.replaceChildren(...items.map(requestRow));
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
        if (items[index]===item) change(operation);
      };
      actions.append(control);
    }
    const move = to => items.splice(to, 0, ...items.splice(index, 1));
    button('↑', () => move(index - 1), index <= Number(playing), 'Subir');
    button('↓', () => move(index + 1), active || index === items.length - 1, 'Bajar');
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
    change(() => items.push(entry));
    form.reset();
    title.focus();
  };
  undo.onclick = () => {
    if (!previous) return;
    ({ items, playing } = previous);
    updated = performance.now();
    previous = undefined;
    render();
    save();
  };
  return {
    get chatEnabled() { return chat.checked; },
    receive(item) {
      const entry = chatRequest(item);
      if (!entry) return false;
      if (chat.checked) {
        // Incoming requests must not reset the linked queue or undo a moderator's edit.
        items.push(entry);
        previous?.items.push(entry);
        if (auto.checked) updateStatus();
        else {
          const last = list.lastElementChild;
          if (last && !last.classList.contains('playing')) last.querySelector('[title="Bajar"]').disabled = false;
          list.append(requestRow(entry,items.length-1));
          panel.querySelector('#request-count').textContent = items.length;
        }
        save();
      }
      return true;
    },
    setUpcoming(data) {
      const songs = readRequests(Array.isArray(data) ? data.slice(0,10) : []);
      if (JSON.stringify(songs) === JSON.stringify(upcoming)) return;
      upcoming = songs;
      next.hidden = !songs.length;
      next.textContent = songs.length ? 'Sigue · ' + [songs[0].title, songs[0].artist].filter(Boolean).join(' · ') : '';
      if (auto.checked) {
        updated = performance.now();
        render();
        list.scrollTop = 0;
      }
    },
    serialize: () => items,
    restore(data, chatEnabled = true) {
      chat.checked = chatEnabled !== false;
      items = readRequests(data);
      if (!auto.checked) updated = performance.now();
      playing = false;
      previous = undefined;
      render();
    },
    draw(ctx, x, y, w, h, clock) {
      const elapsed = Math.max(0, clock - updated);
      if (auto.checked) drawRequests(ctx, x, y, w, h, upcoming, false, elapsed, true);
      else drawRequests(ctx, x, y, w, h, items, playing, elapsed, false);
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
