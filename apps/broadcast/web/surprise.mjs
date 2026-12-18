import { formatTime, startChallenge, remaining } from './stream-tools-state.mjs';

const defaults = {
  mode: 'extra', min: 3, max: 7, seconds: 90,
  list: [
    'Si vas en carro, cámbialo por una cicla o una moto.',
    'Avanza a pie. Si vas a pie, solo puedes caminar.',
    'Narra tu misión como reportero de última hora.',
    'El chat decide hacia dónde giras en el próximo cruce.',
    'Habla como testigo protegido hasta que se acabe el tiempo.',
    'Cambia de cámara y sigue la misión sin mirar el mapa.'
  ].join('\n')
};

export function pickSurprise(list, last, random = Math.random) {
  const pool = [...new Set(list.split('\n').map(s => s.trim().slice(0,110)).filter(Boolean))];
  const choices = pool.length > 1 ? pool.filter(s => s !== last) : pool;
  return choices[Math.floor(random()*choices.length)];
}

export function createSurprise(save, prepareDescription) {
  const el = id => document.getElementById('surprise-' + id);
  const enable = el('enabled'), fire = el('fire'), end = el('end'), info = el('info');
  let state, prefs, blocked;
  const current = () => state.goal?.surprise ? state.goal : state.extra;
  function schedule(now) {
    state.next = now + (prefs.min + Math.random()*(prefs.max-prefs.min))*60000;
  }
  function finish(now) {
    if (state.goal?.surprise) state.goal = null;
    state.extra = null;
    schedule(now);
  }
  function launch(now) {
    if (current() || blocked) return;
    const text = pickSurprise(prefs.list,state.last);
    if (!text) return;
    state.last = text;
    const formats = ['horizontal','vertical'].filter(k => state.scene.outputs[k].enabled);
    const goal = startChallenge({name:text,seconds:prefs.seconds},formats,now);
    goal.surprise = true;
    if (prefs.mode === 'replace') {
      goal.name = 'Misión sorpresa';
      goal.description = text;
      prepareDescription(goal, now);
      state.goal = goal;
      state.guide = null;
    } else state.extra = goal;
    state.next = Infinity;
  }
  enable.onchange = () => {
    state.armed = enable.checked;
    schedule(performance.now());
  };
  fire.onclick = () => launch(performance.now());
  end.onclick = () => finish(performance.now());
  for (const key of Object.keys(defaults)) el(key).onchange = () => {
    const input = el(key);
    if (input.type === 'number') {
      prefs[key] = Math.min(+input.max,Math.max(+input.min,Math.round(+input.value)));
      if (prefs.min > prefs.max) {
        if (key === 'max') prefs.min = prefs.max;
        else prefs.max = prefs.min;
      }
    } else prefs[key] = input.value;
    state.scene.streamTools.surprise = {...prefs};
    sync();
    schedule(performance.now());
    save();
  };
  function sync() {
    for (const key of Object.keys(defaults)) el(key).value = prefs[key];
    enable.checked = !!state.armed;
  }
  return {
    activate(next) {
      state = next;
      prefs = {...defaults,...state.scene.streamTools.surprise};
      sync();
      if (!state.next || state.next < performance.now()) schedule(performance.now());
    },
    tick(now, busy) {
      if (!state) return;
      if (blocked && !busy && state.armed && state.next <= now) schedule(now);
      blocked = busy;
      if (state.extra && now >= state.extra.end) finish(now);
      if (!current() && state.next === Infinity) schedule(now);
      const empty = !prefs.list.trim();
      if (state.armed && !empty && now >= state.next) launch(now);
      const goal = current();
      fire.disabled = !!(goal || busy || empty);
      end.hidden = !goal;
      const label = goal ? formatTime(remaining(goal,now)) + ' · ' + (goal.description || goal.name) :
        empty ? 'Escribe al menos un reto.' : !state.armed ? 'Automático apagado' :
        busy ? 'En espera' : 'Próxima en ' + formatTime(Math.max(0,Math.ceil((state.next-now)/1000)));
      if (info.textContent !== label) info.textContent = label;
    }
  };
}

export function drawSurprise(c,state,format,now,rect) {
  const goal = state.extra;
  const active = goal?.formats.has(format) && goal.end > now;
  if (!active && !state.armed) return;
  const {width:w,height:h} = c.canvas;
  const scale = Math.min(w,h)/720;
  const above = rect && rect.top+rect.height > .54;
  const width = active ? 620 : 224;
  const height = active ? 122 : 38;
  c.save();
  c.translate(w/2,above ? .09*h : .82*h-height*scale);
  c.scale(scale,scale);
  c.beginPath(); c.roundRect(-width/2,0,width,height,16);
  c.fillStyle = '#251744f5'; c.fill();
  c.lineWidth = 3; c.strokeStyle = '#ffc347'; c.stroke();
  c.textAlign = 'center';
  c.fillStyle = '#ffc347'; c.font = '900 18px system-ui';
  c.fillText(active ? '⚡ RETO EXTRA   ·   '+formatTime(remaining(goal,now)) : '⚡ MODO SORPRESA',0,26);
  if (active) {
    c.font = 'bold 20px system-ui'; c.fillStyle = 'white';
    let line = '', y = 55;
    for(const word of goal.name.split(/\s+/)) {
      if(line && c.measureText(line+' '+word).width>576) {
        c.fillText(line,0,y,576); y+=25; line='';
      }
      line = line ? line+' '+word : word;
    }
    c.fillText(line,0,y,576);
  }
  c.restore();
}
