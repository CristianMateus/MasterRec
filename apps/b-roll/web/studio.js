import { getTimeline, getPosition, getFrame } from './timeline.js';

const $ = id => document.getElementById(id);
const settings = [...document.querySelectorAll('[data-setting]')];
const transport = ['previous', 'pause', 'next', 'stop'];
const studioHeaders = { 'x-broll-studio': '1' };
let state;
let channelId = localStorage.getItem('broll-channel');
let sectionId = localStorage.getItem('broll-section');
let uploading = false;
let writes = Promise.resolve();
let liveTimeline;

function selectedChannel(snapshot = state) {
  return snapshot.channels.find(channel => channel.id === channelId) || snapshot.channels[0];
}

function selectedSection(snapshot = state) {
  const channel = selectedChannel(snapshot);
  return channel.sections.find(section => section.id === sectionId) || channel.sections[0];
}

function select(channel, section) {
  channelId = channel.id;
  sectionId = section.id;
  localStorage.setItem('broll-channel', channelId);
  localStorage.setItem('broll-section', sectionId);
  render();
}

function report(message, error = false) {
  $('feedback').textContent = message;
  $('feedback').classList.toggle('error', error);
}

async function request(url, options) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The studio could not complete that operation.');
  return result;
}

function change(edit) {
  const operation = writes.then(async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const draft = structuredClone(state);
      edit(draft);
      const response = await fetch('/api/state', {
        method: 'POST',
        headers: { ...studioHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const result = await response.json();
      if (response.status === 409) {
        state = result;
        continue;
      }
      if (!response.ok) throw new Error(result.error || 'Could not save changes.');
      state = result;
      render();
      return;
    }
    render();
    throw new Error('The studio changed in another window. Try again.');
  });
  writes = operation.catch(error => report(error.message, true));
  return operation;
}

function blankSection(name) {
  return { id: crypto.randomUUID(), name, items: [], transition: 'dissolve',
    motion: 'zoom-in', seconds: 5, transitionMs: 550, fit: 'cover' };
}

async function chooseName(heading, value = '') {
  const dialog = $('name-dialog');
  if (dialog.open) return null;
  $('dialog-heading').textContent = heading;
  $('name').value = value;
  dialog.returnValue = '';
  dialog.showModal();
  $('name').select();
  await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
  return dialog.returnValue === 'save' ? $('name').value.trim() : null;
}

function make(tag, classname, value) {
  const node = document.createElement(tag);
  if (classname) node.className = classname;
  if (value !== undefined) node.textContent = value;
  return node;
}

function clipLength(seconds) {
  if (seconds < 60) return Number(seconds.toFixed(1)) + ' s';
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

function renderMedia(section) {
  const list = $('media-list');
  $('media-count').textContent = section.items.length + (section.items.length === 1 ? ' item' : ' items');
  if (!section.items.length) {
    const empty = make('div', 'empty-media');
    empty.append(make('strong', '', 'Drop images and videos here'), make('span', '', 'Or choose Add media to build this section.'));
    list.replaceChildren(empty);
    return;
  }
  const rows = getTimeline(section).entries.map(({ item, duration }, index) => {
    const row = make('div', 'media-row');
    const thumbnail = make(item.kind === 'video' ? 'video' : 'img', 'thumbnail');
    if (item.kind === 'video') { thumbnail.preload = 'metadata'; thumbnail.muted = true; }
    else { thumbnail.alt = ''; thumbnail.loading = 'lazy'; }
    thumbnail.src = '/media/' + item.key;
    const label = make('div', 'media-label');
    label.append(make('strong', '', item.name), make('small', '', (item.kind === 'video' ? 'Video' : 'Photo') + ' · ' + clipLength(duration)));
    const actions = make('div', 'media-actions');
    for (const [symbol, name, distance] of [['↑', 'Move up', -1], ['↓', 'Move down', 1], ['×', 'Remove', 0]]) {
      const button = make('button', 'icon-button', symbol);
      button.title = name;
      button.setAttribute('aria-label', name + ' ' + item.name);
      button.disabled = index + distance < 0 || index + distance >= section.items.length;
      button.onclick = () => change(draft => {
        const items = allSections(draft).find(entry => entry.id === section.id).items;
        const current = items.findIndex(entry => entry.id === item.id);
        const destination = current + distance;
        if (current < 0 || destination < 0 || destination >= items.length) return;
        items.splice(current, 1);
        if (distance) items.splice(destination, 0, item);
      });
      actions.append(button);
    }
    row.append(make('span', 'media-index', index + 1), thumbnail, label, actions);
    return row;
  });
  list.replaceChildren(...rows);
}

function allSections(snapshot) {
  return snapshot.channels.flatMap(channel => channel.sections);
}

function updateTransport() {
  const live = state?.live;
  $('standby').hidden = Boolean(live);
  $('program-status').className = 'program-status' + (live ? (live.playing ? ' live' : ' paused') : '');
  $('program-status').replaceChildren(make('i'), document.createTextNode(live ? (live.playing ? 'Live' : 'Paused') : 'Standby'));
  $('live-name').textContent = live ? live.channelName + ' / ' + live.section.name : 'No section live';
  $('pause').textContent = live && !live.playing ? 'Resume' : 'Pause';
  for (const id of transport) $(id).disabled = !live;
  updatePosition();
}

function updatePosition() {
  const live = state?.live;
  const frame = live && liveTimeline?.total > 0 ? getFrame(liveTimeline, getPosition(live)) : null;
  const label = frame ? (frame.index + 1) + ' of ' + live.section.items.length + ' · ' + frame.entry.item.name : '';
  if ($('clip-position').textContent !== label) $('clip-position').textContent = label;
}

function render() {
  const channel = selectedChannel();
  const section = selectedSection();
  liveTimeline = state.live ? getTimeline(state.live.section) : null;
  $('channel').replaceChildren(...state.channels.map(entry => new Option(entry.name, entry.id, false, entry.id === channel.id)));
  $('channel-name').textContent = channel.name;
  $('section-name').textContent = section.name;
  $('sections').replaceChildren(...channel.sections.map(entry => {
    const button = make('button', 'section-button');
    button.append(make('span', '', '▤'), make('span', '', entry.name));
    button.firstChild.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-current', String(entry.id === section.id));
    if (state.live?.section.id === entry.id) button.append(make('small', '', 'ON AIR'));
    button.onclick = () => select(channel, entry);
    return button;
  }));
  for (const setting of settings) setting.value = section[setting.dataset.setting];
  $('take').disabled = !section.items.length;
  $('add-media').disabled = uploading;
  renderMedia(section);
  updateTransport();
}

function inspectFile(file, kind) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement(kind === 'video' ? 'video' : 'img');
    const cleanup = () => {
      clearTimeout(timeout);
      probe.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
    const fail = () => {
      cleanup();
      reject(new Error('The browser could not read ' + file.name + '.'));
    };
    const timeout = setTimeout(fail, 12000);
    if (kind === 'video') {
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const { duration, videoWidth } = probe;
        if (!Number.isFinite(duration) || duration <= 0 || !videoWidth) return fail();
        cleanup();
        resolve(duration);
      };
    } else {
      probe.onload = () => {
        cleanup();
        resolve(null);
      };
    }
    probe.onerror = fail;
    probe.src = url;
  });
}

async function addFiles(files) {
  if (!files.length || uploading || !state) return;
  uploading = true;
  $('add-media').disabled = true;
  const destination = selectedSection();
  const added = [];
  const rejected = [];
  try {
    for (const [index, file] of files.entries()) {
      report(`Importing ${index + 1} of ${files.length} into ${destination.name}…`);
      try {
        const extension = file.name.split('.').at(-1).toLowerCase();
        const kind = ['mp4', 'webm', 'mov', 'm4v'].includes(extension) ? 'video' : 'image';
        const duration = await inspectFile(file, kind);
        const item = await request('/api/media/' + extension, { method: 'PUT', headers: studioHeaders, body: file });
        added.push({ ...item, id: crypto.randomUUID(), name: file.name, duration });
      } catch (error) {
        rejected.push(file.name + ' (' + error.message + ')');
      }
    }
    if (added.length) await change(draft => allSections(draft).find(section => section.id === destination.id).items.push(...added));
    const summary = added.length ? `Added ${added.length} to ${destination.name}.` : '';
    report([summary, rejected.length ? 'Skipped ' + rejected.join(', ') : ''].filter(Boolean).join(' '), Boolean(rejected.length));
  } finally {
    uploading = false;
    $('add-media').disabled = false;
  }
}

function seek(direction) {
  return change(draft => {
    const live = draft.live;
    if (!live) return;
    const timeline = getTimeline(live.section);
    const { index } = getFrame(timeline, getPosition(live));
    live.offset = timeline.entries[(index + direction + timeline.entries.length) % timeline.entries.length].start;
    live.anchor = Date.now();
    live.transitionFrom = live.offset;
  });
}

function connect() {
  $('channel').onchange = () => {
    const channel = state.channels.find(entry => entry.id === $('channel').value);
    select(channel, channel.sections[0]);
  };
  $('cancel-name').onclick = () => $('name-dialog').close();
  $('add-channel').onclick = async () => {
    const name = await chooseName('New channel');
    if (!name) return;
    const section = blankSection('Main sequence');
    const channel = { id: crypto.randomUUID(), name, sections: [section] };
    await change(draft => draft.channels.push(channel));
    select(channel, section);
  };
  $('rename-channel').onclick = async () => {
    const channel = selectedChannel();
    const name = await chooseName('Rename channel', channel.name);
    if (name) await change(draft => { draft.channels.find(entry => entry.id === channel.id).name = name; });
  };
  $('add-section').onclick = async () => {
    const channel = selectedChannel();
    const name = await chooseName('New section');
    if (!name) return;
    const section = blankSection(name);
    await change(draft => draft.channels.find(entry => entry.id === channel.id).sections.push(section));
    select(channel, section);
  };
  $('rename-section').onclick = async () => {
    const section = selectedSection();
    const name = await chooseName('Rename section', section.name);
    if (name) await change(draft => { allSections(draft).find(entry => entry.id === section.id).name = name; });
  };
  for (const setting of settings) {
    setting.onchange = () => {
      const section = selectedSection();
      const key = setting.dataset.setting;
      if (!setting.value || !setting.validity.valid) {
        setting.value = section[key];
        report('Enter a value within ' + setting.min + '–' + setting.max + '.', true);
        return;
      }
      const value = setting.type === 'number' ? Number(setting.value) : setting.value;
      return change(draft => { allSections(draft).find(entry => entry.id === section.id)[key] = value; });
    };
  }
  $('add-media').onclick = () => $('files').click();
  $('files').onchange = () => {
    const files = [...$('files').files];
    $('files').value = '';
    return addFiles(files);
  };
  const list = $('media-list');
  list.ondragover = event => {
    event.preventDefault();
    if (!uploading) list.classList.add('dragover');
  };
  list.ondragleave = event => {
    if (!list.contains(event.relatedTarget)) list.classList.remove('dragover');
  };
  list.ondrop = event => {
    event.preventDefault();
    list.classList.remove('dragover');
    return addFiles([...event.dataTransfer.files]);
  };
  window.addEventListener('dragover', event => event.preventDefault());
  window.addEventListener('drop', event => event.preventDefault());
  $('take').onclick = () => {
    const channel = selectedChannel();
    const section = selectedSection();
    return change(draft => {
      const latest = allSections(draft).find(entry => entry.id === section.id);
      if (!latest.items.length) return;
      draft.live = { section: structuredClone(latest), channelName: channel.name,
        playing: true, offset: 0, anchor: Date.now(), transitionFrom: 0 };
    });
  };
  $('pause').onclick = () => change(draft => {
    if (!draft.live) return;
    const now = Date.now();
    draft.live.offset = getPosition(draft.live, now);
    draft.live.anchor = now;
    draft.live.playing = !draft.live.playing;
  });
  $('previous').onclick = () => seek(-1);
  $('next').onclick = () => seek(1);
  $('stop').onclick = () => change(draft => { draft.live = null; });
  $('open-output').onclick = async () => {
    const button = $('open-output');
    button.disabled = true;
    try {
      await request('/api/output-window', { method: 'POST', headers: studioHeaders });
      report('Output window opened. Double-click it to toggle fullscreen.');
    } catch (error) {
      report(error.message, true);
    } finally {
      button.disabled = false;
    }
  };
  $('copy-output').onclick = async () => {
    const url = location.origin + '/output';
    try {
      await navigator.clipboard.writeText(url);
      report('OBS URL copied.');
    } catch {
      report(url);
    }
  };
}

try {
  state = await request('/api/state');
  render();
  connect();
  setInterval(updatePosition, 250);
} catch (error) {
  report(error.message, true);
}
