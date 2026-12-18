const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const subtitle = item => [item.artist, item.fan && 'Pidió ' + item.fan].filter(Boolean).join('  ·  ');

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
  let items = [];
  let playing = false;
  let previous;

  function change(operation) {
    previous = { items: items.slice(), playing };
    operation();
    render();
    save();
  }

  function render() {
    panel.querySelector('#request-count').textContent = items.length;
    undo.hidden = !previous;
    list.replaceChildren(...items.map((item, index) => {
      const row = document.createElement('li');
      const active = playing && index === 0;
      row.classList.toggle('playing', active);
      row.textContent = (active ? 'Suena · ' : '') + [item.title, subtitle(item)].filter(Boolean).join(' · ');
      const actions = document.createElement('div');
      function button(label, operation, disabled = false, hint = label) {
        const control = document.createElement('button');
        control.type = 'button';
        control.textContent = label;
        control.title = hint;
        control.setAttribute('aria-label', hint + ' · ' + item.title);
        control.disabled = disabled;
        control.onclick = () => change(operation);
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
    }));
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
    previous = undefined;
    render();
    save();
  };
  return {
    serialize: () => items,
    restore(data) {
      items = readRequests(data);
      playing = false;
      previous = undefined;
      render();
    },
    draw: (ctx, x, y, w, h) => drawRequests(ctx, x, y, w, h, items, playing)
  };
}

export function drawRequests(ctx, x, y, w, h, items, playing) {
  if (!items.length || w <= 0 || h <= 0) return;
  const rows = Math.min(5, items.length);
  const scale = Math.min(w / 420, h / 340);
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
    ctx.fillText('PETICIONES MUSICALES', 18, 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e0e6f4';
    ctx.fillText(items.length > rows ? '+' + (items.length - rows) + ' más' : items.length + ' en lista', width - 18, 27);
    ctx.textAlign = 'left';
    for (let i = 0; i < rows; i++) {
      const top = 50 + i * 56;
      const active = playing && i === 0;
      const detail = subtitle(items[i]);
      ctx.fillStyle = '#ffffff20';
      ctx.fillRect(18, top, width - 36, 1);
      ctx.fillStyle = '#ff7189';
      ctx.font = 'bold 18px system-ui';
      ctx.fillText(active ? '▶' : String(i + 1 - Number(playing)).padStart(2, '0'), 18, top + 28);
      ctx.fillStyle = active ? '#ff94a6' : '#fff';
      ctx.font = 'bold 20px system-ui';
      ctx.fillText(items[i].title, 56, top + (detail ? 18 : 28), width - 74);
      if (detail) {
        ctx.font = '15px system-ui';
        ctx.fillStyle = '#c6cbd7';
        ctx.fillText(detail, 56, top + 40, width - 74);
      }
    }
  } finally { ctx.restore(); }
}
