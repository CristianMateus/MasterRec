const storageKey = 'masterrec-coin-jar-v1';
const design = { title: 'MONEDAS', success: '¡META LOGRADA!', color: '#62f5dc', ink: '#ffffff' };
const positive = n => Number.isSafeInteger(n) && n > 0;

export function createCoinJar($, edit) {
  let state = { room: '', live: '0', general: '0', mode: 'live', goal: 50, ids: [] };
  let notice = 'Conecta TikTok';
  function connection(phase, count) {
    notice = {
      offline: 'Conecta TikTok', connecting: 'Conectando TikTok…', retry: 'Reconectando TikTok…',
      loading: 'Cargando regalos…', catalog: count ? '' : 'Sin precios · reintentando'
    }[phase];
    $('#jar-connection').textContent = phase === 'offline'
      ? 'Conecta TikTok en Conexión directa para contar regalos.'
      : notice || 'TikTok conectado · ' + count + ' regalos con precio';
  }
  let warning = '', failed = false;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && positive(saved.goal) && ['live','general'].includes(saved.mode) &&
        [saved.live,saved.general].every(n => typeof n === 'string' && /^\d+$/.test(n)) &&
        Array.isArray(saved.ids)) state = saved;
  } catch { failed = true; }
  const seen = new Set(state.ids);
  const balance = () => BigInt(state[state.mode]);
  const goal = () => BigInt(state.goal);
  const status = () => {
    $('#jar-status').textContent = [balance() + ' / ' + state.goal + ' monedas', warning,
      failed ? 'No se pudo guardar el saldo local.' : ''].filter(Boolean).join(' · ');
  };
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      failed = false;
    } catch { failed = true; }
    status();
  }
  let clock = 0, sample = null, until = 0, celebration = -Infinity;
  let drops = [];
  function clear() {
    sample = null;
    drops = [];
    celebration = -Infinity;
  }
  function animate(amount, won) {
    const n = Number(amount > 12n ? 12n : amount);
    for (let i = 0; i < n && drops.length < 24; i++) {
      drops.push({ start: clock + i * 46, x: 65 + Math.random() * 110, tilt: Math.random() * 3 });
    }
    if (won) celebration = clock;
  }
  function enterRoom(room) {
    if (!room || state.room === room) return;
    state.room = room;
    state.live = '0';
    warning = '';
    clear();
    save();
  }
  function receive({ room, totalCoins, eventId }) {
    if (!room || (state.room && room !== state.room)) return;
    if (!state.room) enterRoom(room);
    if (!positive(totalCoins) || !eventId) {
      warning = !positive(totalCoins) ? 'Precio o cantidad no disponible' : 'Identificador no disponible';
      status();
      return;
    }
    if (seen.has(eventId)) return;
    seen.add(eventId);
    state.ids.push(eventId);
    if (state.ids.length > 4096) seen.delete(state.ids.shift());
    if (sample !== null) clear();
    const before = balance(), amount = BigInt(totalCoins);
    for (const key of ['live','general']) state[key] = String(BigInt(state[key]) + amount);
    warning = '';
    animate(amount, before < goal() && balance() >= goal());
    save();
  }
  $('#jar-mode').value = state.mode;
  $('#jar-mode').onchange = e => { state.mode = e.target.value; clear(); save(); };
  $('#jar-goal').value = state.goal;
  $('#jar-goal').onchange = e => {
    if (positive(e.target.valueAsNumber)) state.goal = e.target.valueAsNumber;
    e.target.value = state.goal;
    clear();
    save();
  };
  $('#jar-reset').onclick = () => {
    if (!confirm('¿Reiniciar el saldo ' + (state.mode === 'live' ? 'del directo' : 'general') +
        ' de ' + balance() + ' monedas?')) return;
    state[state.mode] = '0';
    clear();
    save();
  };
  function simulate(finish) {
    const before = sample ?? balance();
    sample = finish ? goal() : before + 100n;
    until = clock + 5000;
    animate(finish ? 12n : 100n, finish || (before < goal() && sample >= goal()));
  }
  $('#jar-sample').onclick = () => simulate(false);
  $('#jar-finish').onclick = () => simulate(true);
  for (const key in design) $('#jar-' + key).onchange = e => edit('jar_' + key, e.target.value);
  status();
  return {
    enterRoom, receive, connection,
    inspect(box) {
      for (const key in design) $('#jar-' + key).value = box['jar_' + key] ?? design[key];
    },
    tick(now) {
      clock = now;
      if (sample !== null && now >= until) clear();
      if (drops.length) drops = drops.filter(d => now - d.start < 950);
    },
    draw(c, box, x, y, w, h) {
      const total = sample ?? balance();
      const scale = Math.min(w / 240, h / 308);
      if (!(scale > 0)) return;
      c.save();
      try {
        c.translate(x + w/2, y + h/2);
        c.scale(scale, scale);
        c.translate(-120, -154);
        paint(c, box, total, goal(), drops, clock, clock - celebration, sample !== null);
        if (notice && sample === null) {
          c.beginPath();
          c.roundRect(14,2,212,26,13);
          c.fillStyle = '#081831ed';
          c.fill();
          c.fillStyle = '#ffe3a1';
          c.font = 'bold 16px Segoe UI';
          c.fillText(notice,120,15,196);
        }
      } finally { c.restore(); }
    }
  };
}

function gradient(c, x, y, dx, dy, colors) {
  const g = c.createLinearGradient(x, y, dx, dy);
  colors.forEach((v,i) => g.addColorStop(i/(colors.length-1), v));
  return g;
}
function coin(c, x, y, angle, squash, gold) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.scale(1,squash);
  c.beginPath();
  c.arc(0,0,14,0,Math.PI*2);
  c.fillStyle = gold;
  c.fill();
  c.strokeStyle = '#a54c04';
  c.lineWidth = 1.6;
  c.stroke();
  c.beginPath();
  c.arc(0,0,10,0,Math.PI*2);
  c.strokeStyle = '#fff5a4';
  c.stroke();
  c.fillStyle = '#bc6207';
  c.fillRect(-2,-6,4,12);
  c.restore();
}
function paint(c, box, total, goal, drops, now, elapsed, preview) {
  const tint = box.jar_color || design.color;
  const fill = Math.min(1, Number(total)/Number(goal));
  const top = 214 - 139 * fill;
  const gold = gradient(c,-8,-13,8,13,['#fffbd2','#ffcd30','#ff9807','#ffed76']);
  const glass = gradient(c,32,0,208,0,[tint+'cc','#ffffff66',tint+'24','#12325138','#ffffff20',tint+'99']);
  const body = new Path2D('M56 56 Q56 68 42 77 Q31 84 31 106 L31 193 Q31 226 61 229 Q120 235 179 229 Q209 226 209 193 L209 106 Q209 84 198 77 Q184 68 184 56 Z');
  c.fillStyle = glass;
  c.fill(body);
  c.save();
  c.clip(body);
  // Offset whole rows from the surface so the top coins retain their outline.
  if (total) {
    c.fillStyle = '#d6800c';
    c.fillRect(34,top+12,172,219-top);
    for (let row=0; row<12; row++) {
      const y = top+5+row*14;
      if (y > 239) break;
      for (let i=0; i<8; i++) {
        const wave = Math.sin(i*71+row*43);
        coin(c,35+i*25+(row%2)*12,y+wave*3,wave*.55,.65+wave*.21,gold);
      }
    }
  }
  c.restore();
  for (const d of drops) {
    const t = (now-d.start)/950;
    if (t < 0) continue;
    const floor = top-5;
    const y = t < .64 ? 14+(floor-14)*(t/.64)**2 :
      floor-31*Math.abs(Math.sin((t-.64)*17.45))*(1-t)/.36;
    coin(c,d.x,y,d.tilt+t*5,.3+.7*Math.abs(Math.cos(t*9)),gold);
  }
  c.strokeStyle = '#e8ffff';
  c.lineWidth = 3;
  c.stroke(body);
  c.lineCap = 'round';
  c.strokeStyle = '#ffffffaa';
  c.lineWidth = 7;
  c.stroke(new Path2D('M46 135 L46 104 Q46 92 57 86 M46 151 L46 156 M195 166 L195 190 Q195 212 174 214'));
  c.beginPath();
  c.roundRect(43,37,154,24,12);
  c.fillStyle = glass;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = '#edffff';
  c.stroke();
  c.beginPath();
  c.ellipse(120,39,71,6,0,0,Math.PI*2);
  c.stroke();
  const won = elapsed < 3200;
  if (won) {
    for (let i=0; i<22; i++) {
      const t = (elapsed/1300+i*.137)%1;
      c.fillStyle = i%2 ? tint : '#ffdf54';
      c.fillRect(7+(i*73)%222,12+t*t*211,4,8);
    }
  }
  c.beginPath();
  c.roundRect(9,230,222,74,19);
  c.fillStyle = '#081831f5';
  c.fill();
  c.strokeStyle = tint;
  c.lineWidth = 2;
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = tint;
  c.font = 'bold 16px Segoe UI';
  const title = won ? box.jar_success ?? design.success : box.jar_title ?? design.title;
  c.fillText((preview ? 'PRUEBA · ' : '') + title,120,246,196);
  c.fillStyle = box.jar_ink || design.ink;
  c.font = 'bold 23px Segoe UI';
  c.fillText(total + ' / ' + goal + '  ·  ' + (total*100n/goal) + '%',120,272,201);
  c.fillStyle = '#ffffff33';
  c.fillRect(29,290,182,5);
  c.fillStyle = tint;
  c.fillRect(29,290,182*fill,5);
}
