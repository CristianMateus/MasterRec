import { confirmAction } from './dialogs.mjs';
import { actions, newCue, presets } from './sequences.mjs';

const $ = id => document.getElementById(id);
function button(text, click) {
  const item = document.createElement('button');
  item.type = 'button';
  item.textContent = text;
  item.onclick = click;
  return item;
}

export function cueEditor({ soundboard, scene, scenes, sources, save, launch, cancel, show }) {
  let cues = [], current, running;
  const select = $('cue-select');
  const trigger = $('cue-event');
  const preset = $('cue-preset');
  for (const [key, text] of Object.entries(actions)) $('step-kind').add(new Option(text, key));
  for (const name of Object.keys(presets)) preset.add(new Option(name, name));

  function renderBinding() {
    $('cue-bind').textContent = current ? soundboard.binding(current) : 'Asignar atajo';
  }
  const quick = $('quick-sequence');
  $('quick-run').onclick = () => {
    const cue = cues.find(item => item.id === quick.value);
    if (cue) launch(cue);
  };
  function controls() {
    const previous = quick.value;
    quick.replaceChildren(...cues.map(cue => new Option(cue.name, cue.id, false, cue.id === previous)));
    $('cue-buttons').replaceChildren(...cues.map(cue => {
      const item = button(cue.name, () => launch(cue));
      item.setAttribute('aria-pressed', String(running === cue.id));
      item.title = soundboard.binding(cue);
      const hint = document.createElement('small');
      hint.textContent = running === cue.id ? 'En curso' : cue.binding ? item.title :
        cue.steps.length === 1 ? actions[cue.steps[0].type] : cue.steps.length + ' pasos';
      item.append(hint);
      return item;
    }));
    select.replaceChildren(...cues.map(cue => new Option(cue.name, cue.id, false, cue === current)));
  }
  function field(step, choices) {
    const input = document.createElement(choices ? 'select' : 'input');
    input.setAttribute('aria-label', actions[step.type]);
    if (choices) {
      input.add(new Option('Selecciona…', ''));
      for (const choice of choices) input.add(new Option(choice.name, choice.id));
    } else input.maxLength = 90;
    input.value = step.value;
    input.oninput = () => { step.value = input.value; save(); };
    return input;
  }
  function steps() {
    $('cue-steps').replaceChildren(...(current?.steps ?? []).map((step, index, list) => {
      const row = document.createElement('div');
      row.className = 'actions';
      const label = document.createElement('span');
      label.textContent = (index + 1) + '. ' + actions[step.type];
      row.append(label);
      if (step.type === 'scene') row.append(field(step, scenes.values()));
      if (step.type === 'sound' || step.type === 'bed') row.append(field(step, soundboard.serialize().slots));
      if (step.type === 'effect') row.append(field(step, sources()));
      if (step.type === 'title' || step.type === 'hold') row.append(field(step));
      if (step.type === 'dim') {
        const percent = field(step);
        Object.assign(percent, { type: 'number', min: 0, max: 90 });
        row.append(percent, '%');
      }
      if (['title', 'wait', 'clear'].includes(step.type)) {
        const duration = document.createElement('input');
        duration.setAttribute('aria-label', 'Duración en milisegundos');
        Object.assign(duration, { type: 'number', min: 100, max: 60000, value: step.ms });
        duration.onchange = () => {
          step.ms = Math.min(60000, Math.max(100, Number(duration.value)));
          duration.value = step.ms;
          save();
        };
        row.append(duration, 'ms');
      }
      function move(to) {
        list.splice(index, 1);
        if (to !== undefined) list.splice(to, 0, step);
        steps();
        save();
      }
      const up = button('↑', () => move(index - 1)), down = button('↓', () => move(index + 1));
      up.disabled = index === 0;
      down.disabled = index === list.length - 1;
      row.append(up, down, button('Quitar', async () => { if (await confirmAction('¿Quitar este paso de la secuencia?')) move(); }));
      return row;
    }));
  }
  function choose(cue) {
    current = cue;
    $('cue-name').value = current?.name ?? '';
    trigger.value = current?.event ?? '';
    for (const id of ['cue-name', 'cue-delete', 'cue-bind', 'add-step', 'cue-event']) $(id).disabled = !current;
    renderBinding();
    controls();
    steps();
  }
  function add(cue) {
    cues.push(cue);
    choose(cue);
    $('direction').open = $('cue-editor').open = true;
    save();
  }
  $('cue-new').onclick = () => add(newCue(preset.value || 'Nueva secuencia', presets[preset.value] ?? []));
  $('pin-scene').onclick = () => {
    show('cues');
    const existing = cues.find(cue => cue.steps.length === 1 && cue.steps[0].type === 'scene' && cue.steps[0].value === scene().id);
    if (existing) choose(existing);
    else add(newCue(scene().name, [['scene', scene().id]]));
    $('cue-editor').open = true;
    $('cue-bind').focus();
    soundboard.bind(current);
  };
  $('cue-delete').onclick = async () => {
    if (!await confirmAction('¿Eliminar «' + current.name + '» y su atajo?')) return;
    if (current.id === running) cancel();
    cues.splice(cues.indexOf(current), 1);
    choose(cues[0]);
    soundboard.controls(cues, launch, renderBinding);
    save();
  };
  $('cue-bind').onclick = () => soundboard.bind(current);
  $('cue-name').onchange = event => {
    current.name = event.target.value.trim() || current.name;
    event.target.value = current.name;
    controls();
    save();
  };
  trigger.onchange = () => {
    if (trigger.value) for (const cue of cues) if (cue.event === trigger.value) cue.event = '';
    current.event = trigger.value;
    save();
  };
  select.onchange = () => choose(cues.find(item => item.id === select.value));
  $('add-step').onclick = () => {
    const type = $('step-kind').value;
    current.steps.push({ type, value: type === 'dim' ? '50' : '', ms: 1000 });
    steps();
    save();
  };
  $('cue-editor').ontoggle = () => { if ($('cue-editor').open) steps(); };
  return {
    steps, serialize: () => cues,
    running(id) { running = id; controls(); },
    fire(event, formats) {
      const cue = cues.find(item => item.event === event);
      if (cue && !running) launch(cue, formats);
    },
    restore(saved) {
      cues = Array.isArray(saved) ? saved : Object.entries(presets).map(([name, list]) => newCue(name, list));
      for (const cue of cues) {
        if (cue.name === 'Rueda de la Fortuna' && cue.steps.map(step => step.type).join() === 'dim,title,wheel,pause,spin,wait,clear,reset' &&
          cue.steps[5].ms === 4000) cue.steps[5].type = 'result';
      }
      choose(cues[0]);
      soundboard.controls(cues, launch, renderBinding);
    }
  };
}
