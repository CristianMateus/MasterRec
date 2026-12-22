import { confirmAction } from './dialogs.mjs';
const labels = { viewers:'Espectadores', likes:'Likes', people:'Participantes', comments:'Comentarios',
  followers:'Seguidores', gifts:'Regalos', other:'Progreso' };
const actions = { mark:'Marcar cumplida', wheel:'Girar ruleta', voice:'Anunciar con TTS', avatar:'Avatar · celebrar', timer:'Iniciar temporizador' };
const counters = ['viewers','likes'];
const manual = ['other','gifts'];
const integer = n => Number.isSafeInteger(n) && n >= 0 && n < 1e9;

export function stepsFrom(value) {
  const parts = value.split(',').map(part => part.trim());
  const steps = parts.map(Number);
  if (steps.length <= 20 && steps.every((n,i) => /^\d+$/.test(parts[i]) && integer(n) && n > (steps[i-1] ?? 0))) return steps;
}

export function newGoal(config) {
  return { config, value:0, index:0, names:new Set(), pending:false, paused:false, deadline:0 };
}

// The widget reads this state. Only input events and the operator advance it.
export function progress(g, event, now) {
  const c = g.config;
  if (g.index >= c.steps.length || g.busy) return;
  const threshold = c.steps[g.index];
  if (event.manual !== undefined) {
    if (!integer(event.manual)) return;
    g.value = event.manual;
    if (counters.includes(c.metric)) g.paused = true;
    g.since = undefined;
    g.pending = g.value >= threshold;
    return;
  }
  if (!c.auto || g.paused) return;
  if (counters.includes(c.metric)) {
    if (!event.stats) return;
    const n = event.stats[c.metric];
    if (!integer(n)) { g.since = undefined; return; }
    if (now - g.last > 1800) g.since = undefined;
    g.last = now;
    g.value = n;
    if (g.pending) return;
    if (n < threshold) { g.since = undefined; return; }
    g.since ??= now;
    if (now - g.since < c.hold * 1000) return;
  } else {
    const item = event.item;
    if (item?.type !== 'tiktok' || !!item.follower !== (c.metric === 'followers')) return;
    if (c.metric !== 'comments') {
      const name = item.name.normalize('NFKC').trim().toLowerCase().replace(/^@/,'');
      if (!name || g.names.has(name)) return;
      g.names.add(name);
    }
    g.value++;
  }
  if (g.value >= threshold) g.pending = true;
}

export function advance(g) {
  if (!g.pending) return;
  g.index++;
  g.pending = false;
  g.since = undefined;
  g.deferred = false;
  if (g.value >= g.config.steps[g.index] && (!g.config.auto || g.paused || !counters.includes(g.config.metric))) g.pending = true;
}

export function createLiveGoals({ scene, save, tts, avatar, sounds }) {
  const $ = id => document.getElementById('goal-' + id);
  const dialog = $('dialog'), form = $('form'), f = form.elements, list = $('list'), arm = $('arm');
  const visible = (g, id) => g.config.scene === null || g.config.scene === id;
  let goals = [], active = [], editing, origin, stats = {};
  arm.checked = false;

  function hints() {
    const m = f.metric.value;
    f.tracking.disabled = manual.includes(m);
    if (f.tracking.disabled) f.tracking.value = 'manual';
    $('hold').hidden = m !== 'viewers' || f.tracking.value !== 'auto';
    $('duration').hidden = f.action.value !== 'timer';
    $('hint').textContent = manual.includes(m) ? 'Control manual. La extensión no confirma regalos ni rachas.' :
      counters.includes(m) ? 'Usa el total visible en TikTok. Un ajuste a mano pausa la detección hasta que pulses Reanudar.' :
      'Cuenta desde que creas la meta. Los participantes y seguidores se distinguen por nombre visible.';
  }
  f.metric.onchange = () => { f.tracking.value = 'auto'; hints(); };
  f.tracking.onchange = f.action.onchange = hints;
  function edit(g) {
    editing = g;
    origin = scene()?.id;
    if (!origin) return;
    const c = g?.config;
    form.reset();
    f.action.replaceChildren(...Object.entries(actions).map(([id,label]) => new Option(label,id)));
    for (const slot of sounds.serialize().slots) {
      if (slot.asset && !slot.loop) f.action.add(new Option('Sonido · ' + slot.name, 'sound:' + slot.id));
    }
    f.title.value = c?.title ?? '';
    f.metric.value = c?.metric ?? 'viewers';
    f.tracking.value = c && !c.auto ? 'manual' : 'auto';
    f.steps.value = c?.steps.join(', ') ?? '3, 5, 10';
    f.scope.value = c?.scene === null ? 'global' : 'scene';
    f.hold.value = c?.hold ?? 10;
    f.seconds.value = c?.seconds ?? 60;
    f.action.value = c?.action ?? 'mark';
    f.execution.value = c?.execute ? 'auto' : 'confirm';
    $('delete').hidden = !g;
    $('error').textContent = '';
    hints();
    dialog.showModal();
    f.title.focus();
  }
  $('new').onclick = () => edit();
  $('close').onclick = () => dialog.close();
  $('delete').onclick = async () => {
    if (!editing || !await confirmAction('¿Eliminar esta meta y su progreso?')) return;
    goals = goals.filter(g => g !== editing);
    dialog.close(); activate(); save();
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const steps = stepsFrom(f.steps.value);
    const error = text => { $('error').textContent = text; };
    if (!steps) return error('Escribe hasta 20 números enteros crecientes. Ejemplo 3, 5, 10.');
    if (!f.title.value.trim() || !f.action.value) return error('Indica el nombre y una acción disponible.');
    if (scene()?.id !== origin) return error('Cambió la escena. Cierra y vuelve a abrir el editor.');
    const metric = f.metric.value;
    const config = { title:f.title.value.trim(), metric, steps, scene:f.scope.value === 'global' ? null : origin,
      action:f.action.value, auto:!manual.includes(metric) && f.tracking.value === 'auto',
      execute:f.execution.value === 'auto', hold:metric === 'viewers' ? Number(f.hold.value) : 0, seconds:Number(f.seconds.value) };
    if (editing) {
      const old = editing.config;
      if (old.metric !== metric || String(old.steps) !== String(steps)) {
        if ((editing.index || editing.value || editing.pending) && !await confirmAction('Cambiar la métrica o los niveles reinicia esta meta. ¿Continuar?')) return;
        goals[goals.indexOf(editing)] = newGoal(config);
      } else {
        editing.config = config;
        editing.since = undefined;
        editing.paused = false;
      }
    } else goals.push(newGoal(config));
    dialog.close(); activate(); save();
  };
  $('reset').onclick = async () => {
    if (!await confirmAction('¿Reiniciar el progreso de todas las escenas y desactivar las acciones automáticas?')) return;
    arm.checked = false;
    goals = goals.map(g => newGoal(g.config));
    activate();
  };

  async function finish(g, skip = false) {
    if (g.busy || !g.pending || !active.includes(g)) return;
    const c = g.config;
    g.busy = true;
    try {
      let ok = true;
      if (!skip) {
        if (c.action === 'wheel') {
          const button = document.getElementById('wheel-spin');
          ok = !button.disabled && document.getElementById('stop-cue').hidden;
          if (ok) button.click();
        } else if (c.action === 'voice') ok = tts.announce('Meta cumplida. ' + c.title);
        else if (c.action === 'avatar') ok = avatar.react('celebrate');
        else if (c.action.startsWith('sound:')) ok = await sounds.playOnce(c.action.slice(6));
        else if (c.action === 'timer') g.deadline = performance.now() + c.seconds * 1000;
      }
      if (!ok) throw Error('Acción no disponible. Revisa la ruleta, voz, avatar o sonido y reintenta.');
      advance(g);
      $('info').textContent = c.title + (skip ? ' · Nivel omitido' : ' · Nivel completado');
    } catch (err) {
      $('info').textContent = err.message;
      g.deferred = true;
    } finally { g.busy = false; refresh(g); }
  }

  function update(event) {
    const now = performance.now();
    for (const g of active) {
      const pending = g.pending;
      progress(g, event, now);
      if (!pending && g.pending && g.config.execute && arm.checked && !g.deferred && !event.manual && g.deadline <= now) void finish(g);
      refresh(g);
    }
  }

  function row(g) {
    const root = document.createElement('article');
    root.innerHTML = '<strong></strong><progress></progress><small></small><div class="live-buttons"><input type="number" min="0" max="999999999" aria-label="Valor manual"><button>Fijar</button><button>−1</button><button>+1</button><button>+5</button><button>Reanudar</button><button>Editar</button></div><div class="live-buttons"><button class="primary">Ejecutar</button><button>Posponer</button><button>Omitir</button></div>';
    const [set,minus,plus,five,resume,editButton,run,later,skip] = root.querySelectorAll('button');
    const input = root.querySelector('input');
    g.ui = { root, input, resume, run, later, editButton, bar:root.querySelector('progress'),
      title:root.querySelector('strong'), line:root.querySelector('small') };
    const adjust = n => {
      if (g.busy) return;
      progress(g, {manual:n}, performance.now());
      g.deferred = false;
      input.value = '';
      refresh(g);
    };
    set.onclick = () => { if (input.reportValidity() && input.value !== '') adjust(input.valueAsNumber); };
    input.onkeydown = e => { if (e.key === 'Enter') set.click(); };
    minus.onclick = () => adjust(Math.max(0,g.value-1));
    plus.onclick = () => adjust(g.value+1);
    five.onclick = () => adjust(g.value+5);
    resume.onclick = () => { g.paused = false; g.since = undefined; refresh(g); };
    editButton.onclick = () => edit(g);
    const remove=document.createElement('button');
    remove.textContent='Eliminar';
    remove.className='delete-small';
    remove.onclick=async()=>{
      if (!await confirmAction('¿Eliminar «'+g.config.title+'» y su progreso?') || g.busy) return;
      goals=goals.filter(goal=>goal!==g);
      activate();save();
    };
    editButton.after(remove);
    g.ui.remove=remove;
    run.onclick = () => finish(g);
    skip.onclick = () => finish(g,true);
    later.onclick = () => { g.deferred = true; refresh(g); };
    refresh(g);
    return root;
  }
  function refresh(g) {
    if (!g.ui) return;
    const c = g.config, u = g.ui, target = c.steps[g.index], done = !target;
    const now = performance.now();
    const seconds = Math.ceil((g.deadline - now)/1000);
    const mode = !c.auto ? 'Manual' : g.paused ? 'En pausa' :
      counters.includes(c.metric) && stats[c.metric] == null ? 'Sin dato · ajuste manual disponible' :
      !g.pending && g.since != null && c.hold ? 'Mantener ' + Math.max(0,Math.ceil(c.hold-(now-g.since)/1000)) + ' s' : 'Detección';
    const title = c.title + ' · ' + (done ? '✓ Completada' : g.value + ' / ' + target);
    const line = [labels[c.metric], c.scene === null ? 'Global' : 'Escena', mode,
      actions[c.action] ?? 'Sonido', seconds > 0 ? seconds + ' s' : g.pending ? (g.deferred ? 'Pospuesta' : 'Pendiente') :
      c.execute && arm.checked ? 'Automática' : 'Confirmar'].join(' · ');
    if (u.title.textContent === title && u.line.textContent === line && u.busy === g.busy) return;
    u.busy = g.busy;
    u.title.textContent = title;
    u.line.textContent = line;
    u.bar.max = target ?? 1;
    u.bar.value = done ? 1 : g.value;
    u.input.placeholder = String(g.value);
    u.resume.hidden = !c.auto || !g.paused;
    u.run.parentNode.hidden = !g.pending;
    u.run.disabled = u.editButton.disabled = g.busy;
    u.later.hidden = !!g.deferred;
    for (const el of u.input.parentNode.children) el.disabled=g.busy || (done && el!==u.editButton && el!==u.remove);
  }
  function activate() {
    const id = scene()?.id;
    for (const g of active) {
      g.ui = null;
      if (!visible(g,id)) g.since = undefined;
    }
    active = goals.filter(g => visible(g,id));
    $('panel').hidden = !active.length;
    $('info').textContent = '';
    list.replaceChildren(...active.map(row));
  }
  arm.onchange = () => active.forEach(refresh);
  setInterval(() => {
    for (const g of active) if (g.deadline) {
      if (g.deadline <= performance.now()) g.deadline = 0;
      refresh(g);
    }
  }, 500);
  return {
    activate,
    open() { if (!active.length) edit(); else $('panel').scrollIntoView({block:'nearest'}); },
    receive(item) { if (item.type === 'tiktok') update({item}); },
    report(data) { stats = data; update({stats}); },
    serialize: () => goals.map(g => g.config),
    restore(data) {
      if (!Array.isArray(data)) return;
      goals = data.filter(c => c && Object.hasOwn(labels,c.metric) && typeof c.title === 'string' &&
        typeof c.action === 'string' && Array.isArray(c.steps) && c.steps.every(integer) && stepsFrom(c.steps.join(','))).map(newGoal);
    },
    draw(ctx, id, x,y,w,h,clock) {
      drawGoals(ctx, id === scene()?.id ? active : goals.filter(g => visible(g,id)), x,y,w,h,clock);
    }
  };
}

export function drawGoals(ctx, goals, x,y,w,h,clock) {
  if (!goals.length || w <= 0 || h <= 0) return;
  const rows = Math.min(3,goals.length);
  const offset = goals.length > rows ? Math.floor(clock/6000) % goals.length : 0;
  const height = 46 + rows*70;
  const scale = Math.min(w/420,h/height);
  ctx.save();
  try {
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.fillStyle = 'rgba(9,20,24,.91)';
    ctx.beginPath(); ctx.roundRect(0,0,420,height,18); ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#86efce';
    ctx.font = 'bold 17px Segoe UI';
    ctx.fillText('METAS DEL LIVE',18,28);
    for (let i=0; i<rows; i++) {
      const g = goals[(i+offset)%goals.length], c = g.config;
      const target = c.steps[g.index], top = 44+70*i;
      const seconds = Math.ceil((g.deadline-clock)/1000);
      const done = !target || g.pending;
      const color = done ? '#ffdc85' : '#80ebce';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 21px Segoe UI';
      ctx.fillText(c.title,18,top+18,260);
      ctx.font = '16px Segoe UI';
      ctx.fillStyle = '#bfd3d4';
      ctx.fillText(labels[c.metric],18,top+38);
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.font = 'bold 20px Segoe UI';
      ctx.fillText(seconds > 0 ? seconds+' s' : done ? '✓ Cumplida' : g.value+' / '+target,402,top+20,115);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#304247'; ctx.fillRect(18,top+48,384,6);
      ctx.fillStyle = color; ctx.fillRect(18,top+48,384*(done ? 1 : Math.min(1,g.value/target)),6);
    }
  } finally { ctx.restore(); }
}
