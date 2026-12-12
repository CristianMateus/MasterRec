import { transitions } from './motion.mjs';

const $ = id => document.getElementById(id);
const guides = {
  cut: 'El cambio es inmediato. Elige otro estilo para suavizarlo.',
  fade: 'La imagen anterior se desvanece sobre la siguiente.',
  smart: 'La misma cámara se mueve entre dos encuadres. Duplica la escena y cambia su tamaño en la copia.',
  slide: 'La nueva escena entra desde la derecha en horizontal y desde abajo en vertical.',
  zoom: 'La escena anterior se amplía hasta desaparecer.',
  wipe: 'La nueva escena cubre la anterior con un barrido.',
  black: 'La imagen pasa por negro antes del cambio.',
  glitch: 'Una distorsión breve marca el cambio.',
  blur: 'La imagen se desenfoca y vuelve a enfocarse.',
  stinger: 'Sube un WebM de hasta 10 segundos y elige el punto del cambio.'
};
const icons = {
  cut: '<path fill="#74dbb6" d="M0 0h21v27H0zM27 0h21v27H27z"/>',
  fade: '<defs><linearGradient id="mix"><stop stop-color="#74dbb6"/><stop offset="1" stop-color="#9383ed"/></linearGradient></defs><rect width="48" height="27" fill="url(#mix)"/>',
  smart: '<rect x="4" y="4" width="34" height="19" rx="2" fill="#588879"/><rect x="23" y="11" width="21" height="13" rx="2" fill="#84efc7"/>',
  slide: '<path fill="#74dbb6" d="M22 0h26v27H22z"/><path stroke="white" stroke-width="2" fill="none" d="M33 14H9l5-5m-5 5 5 5"/>',
  zoom: '<path fill="none" stroke="#74dbb6" stroke-width="2" d="M4 10V4h9m22 0h9v6M4 17v6h9m22 0h9v-6"/><rect x="14" y="8" width="20" height="11" rx="1" fill="#74dbb6"/>'
};

export function createDesk({ scene, scenes, switchScene, addWheel, openSources }) {
  function show(name) {
    $('direction').open = true;
    for (const item of document.querySelectorAll('[data-desk]')) item.setAttribute('aria-pressed', item.dataset.desk === name);
    for (const pane of document.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== name;
    $('rehearsal-panel').hidden = true;
    $('direction').scrollIntoView({ block: 'nearest' });
  }
  for (const item of document.querySelectorAll('[data-desk]')) item.onclick = () => show(item.dataset.desk);
  $('close-rehearsal').onclick = () => { $('rehearsal-panel').hidden = true; };
  $('duplicate-current').onclick = () => $('copy-scene').click();
  $('motion-add').onclick = openSources;
  $('wheel-add').onclick = addWheel;
  $('open-wheel').onclick = () => show('wheel');
  for (const [key, svg] of Object.entries(icons)) {
    const button = document.createElement('button');
    button.dataset.style = key;
    button.innerHTML = '<svg viewBox="0 0 48 27" aria-hidden="true"><rect width="48" height="27" fill="#111c20"/>' + svg + '</svg>';
    button.append(key === 'smart' ? 'Inteligente' : transitions[key]);
    button.onclick = () => {
      $('transition').value = key;
      $('transition').dispatchEvent(new Event('change'));
      $('test-transition').click();
    };
    $('transition-picks').append(button);
  }
  function style() {
    const kind = $('transition').value;
    for (const item of $('transition-picks').children) item.setAttribute('aria-pressed', item.dataset.style === kind);
    $('transition-guide').textContent = guides[kind];
  }
  function refresh() {
    $('scene-guide').textContent = scenes.size < 2 ?
      'Duplica tu escena para preparar otra vista, como Solo cara. Después podrás alternar entre las dos.' :
      'Elige una transición y pulsa la escena que quieres mostrar al aire.';
    $('scene-pads').replaceChildren(...[...scenes.values()].map(item => {
      const button = document.createElement('button');
      const current = item === scene();
      button.disabled = current;
      button.setAttribute('aria-pressed', current);
      const hint = document.createElement('small');
      const { horizontal, vertical } = item.outputs;
      hint.textContent = (current ? 'Actual · ' : '') + (horizontal.enabled && vertical.enabled ? 'Ambos formatos' :
        horizontal.enabled ? 'Horizontal' : 'Vertical');
      button.append(item.name, hint);
      button.onclick = () => { if (!$('scenes').disabled) void switchScene(item.id); };
      return button;
    }));
    $('motion-empty').hidden = Boolean($('motion-source').length);
    $('motion-settings').hidden = !$('motion-empty').hidden;
  }
  return { show, style, refresh };
}
