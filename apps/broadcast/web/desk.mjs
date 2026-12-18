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

// Keep one set of actions authoritative. The preview toolbar only mirrors
// controls and delegates clicks, so a second spin or timer cannot be created.
function previewControls(show) {
  const dock = $('preview-controls');
  const header = document.querySelector('.top');
  const buttons = [...dock.querySelectorAll('[data-action]')];
  const guide = dock.querySelector('[data-guide]');
  const title = $('challenge-name');
  const time = $('challenge-time');
  const status = $('direction-status');

  function update() {
    const goal = !$('challenge-live').hidden;
    const running = !$('stop-cue').hidden;
    const waiting = !$('resume-cue').hidden;
    const spinning = $('wheel-spin').disabled;
    for (const button of buttons) {
      const id = button.dataset.action;
      const original = $(id);
      button.disabled = original.disabled;
      button.hidden = original.hidden || (id.startsWith('challenge-') && !goal) ||
        (id === 'wheel-spin' && waiting) || (id === 'wheel-show' && running) ||
        (id === 'wheel-hide' && running);
      if (['poll-toggle', 'resume-cue', 'challenge-pause', 'challenge-expand', 'challenge-next-page'].includes(id)) {
        button.textContent = original.textContent;
      }
      if (id === 'wheel-spin') button.textContent = spinning && $('wheel-status').textContent === 'Girando…' ? 'Girando…' : 'Girar';
    }
    $('quick-name').textContent = goal ? title.textContent : guide.dataset.name ?? '';
    $('quick-time').textContent = goal ? time.textContent : '';
    $('quick-scope').textContent = goal ? $('challenge-live').dataset.formats : '';
    $('quick-description').hidden = !goal || $('challenge-description').hidden;
    $('quick-prize').hidden = !goal || $('challenge-prize').hidden;
    $('quick-prize').textContent = goal ? $('challenge-prize').textContent : '';
    $('quick-description').textContent = goal ? $('challenge-description').textContent : '';
    $('quick-votes').textContent = $('poll-status').textContent;
    $('quick-result').hidden = !goal && guide.hidden;
    $('quick-run').disabled = running || !$('quick-sequence').value;
    $('quick-sequence').disabled = running || !$('quick-sequence').length;
    $('quick-status').textContent = status.textContent;
    $('quick-status').hidden = goal || (!running && !dock.matches(':focus-within'));
  }

  const observer = new MutationObserver(update);
  for (const button of buttons) {
    const original = $(button.dataset.action);
    button.onclick = () => original.click();
    observer.observe(original, { attributes: true, childList: true });
  }
  observer.observe($('quick-sequence'), { childList: true });
  for (const item of [guide, title, time, status, $('challenge-description'), $('challenge-prize'), $('poll-status'), $('challenge-live'), $('wheel-status')]) {
    observer.observe(item, { attributes: true, childList: true });
  }
  $('quick-sequence').onchange = update;
  $('quick-settings').onclick = () => {
    show('wheel');
    $('direction').scrollIntoView({ block: 'start' });
  };
  $('show-preview-controls').onclick = () => {
    // Keep edits and result rows above the previews from moving the live view.
    $('direction').open = false;
    document.querySelector('[data-jump="preview-controls"]').click();
  };
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px');
  }).observe(header);
  update();
}

export function createDesk({ scene, scenes, switchScene, addWheel, openSources }) {
  const setup = $('setup-nav');
  for (const button of setup.querySelectorAll('button[aria-controls]')) {
    const panel = $(button.getAttribute('aria-controls'));
    const reflectOpen = () => button.setAttribute('aria-expanded', String(panel.open));
    new MutationObserver(reflectOpen).observe(panel, { attributes: true, attributeFilter: ['open'] });
    reflectOpen();
    button.onclick = () => {
      panel.open = !panel.open;
      if (!panel.open) return;
      const top = panel.getBoundingClientRect().top;
      if (top < setup.getBoundingClientRect().bottom || top > innerHeight - 160) {
        panel.scrollIntoView({ block: 'start' });
      }
    };
    panel.querySelector('summary').addEventListener('click', () => {
      if (panel.open) button.focus({ preventScroll: true });
    });
  }
  const rail = $('live-rail');
  const jumps = [...$('live-nav').querySelectorAll('[data-jump]')];
  const goTo = section => {
    const target = $(section);
    if (target instanceof HTMLDetailsElement) target.open = true;
    if (rail.scrollHeight > rail.clientHeight) {
      const workspace = $('studio-workspace');
      if (workspace.getBoundingClientRect().top > document.querySelector('.top').offsetHeight + 18 ||
          workspace.getBoundingClientRect().top < 0) workspace.scrollIntoView({ block: 'start' });
      rail.scrollTop += target.getBoundingClientRect().top - $('live-nav').getBoundingClientRect().bottom - 10;
    } else target.scrollIntoView({ block: 'start' });
  };
  for (const button of jumps) button.onclick = () => goTo(button.dataset.jump);
  new MutationObserver(() => {
    const presenter = $('presenter');
    jumps.find(b => b.dataset.jump === 'presenter').hidden = presenter.hidden;
    if (!presenter.hidden) goTo('presenter');
  }).observe($('presenter'), { attributes: true, attributeFilter: ['hidden'] });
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
  previewControls(show);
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
