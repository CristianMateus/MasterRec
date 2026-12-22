import { confirmAction, notifyUser } from './dialogs.mjs';
import { segmentPreview } from './segment-preview.mjs';
import { prepareImport, videoExtensions } from './local-video.mjs';
import { displayVideo } from './video-profile.mjs';
import { tabFocusClient } from './tab-focus-client.mjs';

// Scene layers own geometry and playlist references. Only live objects own decoders.
const node = (tag, text = '') => {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
};
function button(title, action) {
  const b = node('button', title);
  b.type = 'button';
  b.onclick = async () => {
    b.disabled = true;
    try { await action(); }
    catch (error) { notifyUser(error.message); }
    finally { b.disabled = false; }
  };
  return b;
}
function field(title, input) {
  const label = node('label', title);
  label.append(input);
  return label;
}
function choice(options, value, change) {
  const menu = node('select');
  for (const [key, name] of options) menu.add(new Option(name, key));
  menu.value = value;
  menu.onchange = () => change(menu.value);
  return menu;
}

export function createMultimedia({ currentScene, sources, layouts, liveSources, library, addMedia, save,
  releaseSource, attachAudio, refresh, add, scenes, removeWidget, applyFrame, drawLayer, request }) {
  const tabs = tabFocusClient(request, button, refresh);
  const captures = new Map();
  const layers = scene => (scene === currentScene() ? sources : scene.layers).filter(s => s.kind === 'multimedia');
  const live = () => layers(currentScene());
  const name = key => key.startsWith('capture:') ? 'Ventana o pestaña ' + key.slice(-4) +
    (captures.has(key) ? ' · conectada' : ' · reconectar') : library.get(key)?.name ?? 'Archivo ausente';
  const contents = s => s.playlist.map(key => [key, name(key)]);
  const valid = file => /^(image|video)\//.test(file.type);
  const active = source => sources.includes(source) || [...layouts.values()].some(l => l.program?.layers.some(x => x.source === source));
  const requests = new WeakMap();

  function clearFade(source) {
    clearTimeout(source.fadeTimer);
    if (source.oldUrl) URL.revokeObjectURL(source.oldUrl);
    delete source.oldUrl;
    delete source.previousMedia;
  }
  function clear(source, fade = false) {
    requests.delete(source);
    clearFade(source);
    if (fade && source.media && !source.media.srcObject) {
      source.previousMedia = source.media;
      source.oldUrl = source.url;
      delete source.url;
      source.fadeStart = performance.now();
      source.fadeTimer = setTimeout(() => clearFade(source), 420);
    }
    if (source.media?.srcObject) source.media.srcObject = null;
    releaseSource(source);
    delete source.currentKey;
    delete source.mediaTitle;
  }
  function disconnect(key, render = true) {
    tabs.release(key);
    const stream = captures.get(key);
    captures.delete(key);
    stream?.getTracks().forEach(t => t.stop());
    for (const source of liveSources.values()) if (source.currentKey === key) clear(source);
    if (render) refresh();
  }
  async function connect(key, stillNeeded = () => true) {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: displayVideo(), audio: { restrictOwnAudio: true },
      monitorTypeSurfaces: 'exclude', selfBrowserSurface: 'exclude', systemAudio: 'exclude',
      windowAudio: 'window', surfaceSwitching: 'exclude'
    });
    const track = stream.getVideoTracks()[0];
    if (!['window','browser'].includes(track?.getSettings().displaySurface)) {
      stream.getTracks().forEach(t => t.stop());
      throw new Error('Elige una ventana o pestaña específica.');
    }
    if (!stillNeeded() || captures.has(key)) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    captures.set(key, stream);
    track.contentHint = 'motion';
    track.onended = () => { if (captures.get(key) === stream) disconnect(key); };
  }
  async function load(key) {
    const stream = captures.get(key);
    const file = library.get(key)?.file;
    if (!stream && !file) throw new Error('Revisa el archivo o reconecta la ventana antes de mostrarla.');
    const media = node(file?.type.startsWith('image/') ? 'img' : 'video');
    const url = file && URL.createObjectURL(file);
    const dispose = () => {
      if (url) URL.revokeObjectURL(url);
      if (media instanceof HTMLVideoElement) {
        media.pause();
        media.srcObject = null;
        media.removeAttribute('src');
        media.load();
      }
    };
    let timer;
    try {
      if (media instanceof HTMLImageElement) {
        media.src = url;
        await media.decode();
      } else {
        media.muted = true;
        media.playsInline = true;
        await new Promise((resolve, reject) => {
          media.onloadeddata = resolve;
          media.onerror = reject;
          timer = setTimeout(reject, 12000);
          if (stream) {
            media.srcObject = stream;
            media.play().catch(reject);
          } else media.src = url;
        });
      }
      return { media, url, stream, dispose };
    } catch {
      dispose();
      throw new Error('No se pudo preparar ' + name(key) + '. Comprueba el formato o la conexión.');
    } finally {
      clearTimeout(timer);
      media.onerror = media.onloadeddata = null;
    }
  }
  async function preview(key) {
    const resource = await load(key);
    const dialog = node('dialog');
    dialog.className = 'media-review';
    if (!resource.stream && resource.media instanceof HTMLVideoElement) {
      resource.media.controls = true;
      resource.media.muted = true;
    }
    dialog.append(node('strong', 'Vista privada · ' + name(key)), resource.media, button('Cerrar', () => dialog.close()));
    dialog.onclose = () => { resource.dispose(); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
  }
  function apply(source, cue, resource) {
    if (cue.key === 'hide') return clear(source);
    if (cue.key === 'pause') return source.media?.pause?.();
    if (cue.key === 'resume') return void source.media?.play?.().catch(() => {});
    clear(source, cue.fade);
    const { media, stream, url } = resource;
    Object.assign(source, { media, url, currentKey: cue.key, mediaTitle:cue.titles?.[cue.position??0] });
    if (media instanceof HTMLVideoElement) {
      if (!stream || stream.getAudioTracks().length) attachAudio(source, stream);
      if (!stream) {
        media.muted = false;
        if (cue.autoplay !== false) void media.play().catch(() => {});
      }
    }
  }

  function missingCapture(key, target) {
    const error = new Error('Falta la ventana o pestaña de ' + target.name + '.');
    error.recover = (panel, retry, connected) => {
      const row = node('div');
      row.className = 'actions';
      panel.append(row);
      const message = node('small', name(key));
      row.append(message, button('Reconectar', async () => {
        try {
          if (!captures.has(key)) await connect(key, () => row.isConnected);
        } catch (e) {
          message.textContent = e.name === 'NotAllowedError' ? 'Selección cancelada. Puedes volver a intentarlo.' : e.message;
          return;
        }
        if (!row.isConnected) return;
        refresh();
        connected();
        row.replaceChildren(node('small', 'Conectada · Comprueba la captura antes de continuar.'),
          button('Vista privada', () => preview(key)), button('Reintentar', retry));
      }));
    };
    return error;
  }

  // Finish decoding every requested change before replacing any on-air media.
  async function prepare(scene, step) {
    const changingScene = scene !== currentScene();
    const pending = [];
    const dispose = () => pending.forEach(p => p.resource?.dispose());
    try {
      for (const [id, cue] of Object.entries(step.multimedia ?? {})) {
        const target = layers(scene).find(s => s.id === id);
        if (!target) throw new Error('Revisa el widget de este segmento. La escena ya no lo contiene.');
        const action = ['hide','pause','resume'].includes(cue.key);
        if (!action && !target.playlist.includes(cue.key)) throw new Error('Vuelve a elegir el recurso en el segmento.');
        if (cue.key.startsWith('capture:') && !captures.has(cue.key)) throw missingCapture(cue.key, target);
        pending.push({ id, cue, resource: action ? null : await load(cue.key) });
      }
      // Activate only the first linked capture. Loading a private preview never enters this path.
      const linked = pending.find(p => p.resource?.stream && tabs.linked(p.cue.key));
      if (linked) await tabs.focus(linked.cue.key);
      return { dispose, commit() {
        const targets = pending.map(p => live().find(s => s.id === p.id));
        if (targets.some(s => !s) || pending.some(p => p.resource?.stream && captures.get(p.cue.key) !== p.resource.stream)) {
          throw new Error('El recurso cambió mientras se preparaba.');
        }
        pending.forEach((p, i) => {
          apply(targets[i], changingScene ? { ...p.cue, fade: false } : p.cue, p.resource);
          p.resource = null;
        });
        if (pending.length && !changingScene) refresh();
      } };
    } catch (error) { dispose(); throw error; }
  }

  function geometry(parent, source, scene) {
    const details = node('details');
    details.append(node('summary', 'Encuadre de la escena · ' + source.name));
    for (const [format, box] of Object.entries(source.boxes)) {
      if (!scene.outputs[format].enabled || box.included === false) continue;
      const grid = node('div');
      details.append(node('small', format === 'horizontal' ? 'Horizontal · %' : 'Vertical · %'), grid);
      for (const [key, title] of [['x','Izquierda'],['y','Arriba'],['w','Ancho'],['h','Alto']]) {
        const input = node('input');
        input.type = 'number';
        input.min = ['w','h'].includes(key) ? 1 : 0;
        input.max = 100;
        input.step = 0.1;
        input.value = Number(box[key].toFixed(2));
        input.onchange = () => {
          box[key] = Math.min(100, Math.max(+input.min, Number(input.value)));
          input.value = box[key];
          save();
        };
        grid.append(field(title, input));
      }
      details.append(field('Ajuste', choice([['contain','Encajar'],['cover','Rellenar'],['stretch','Estirar']], box.fit,
        value => { box.fit = value; delete box.content; save(); })));
    }
    parent.append(details);
  }
  function imports(parent, source, assign, selected, appendBatch) {
    const row = node('div');
    const files = node('input');
    files.type = 'file';
    files.multiple = true;
    files.accept = 'image/*,video/*,' + videoExtensions;
    files.hidden = true;
    const append = key => {
      if (!source.playlist.includes(key)) source.playlist.push(key);
      assign(key);
      refresh();
    };
    const ingest = async inputs => {
      const scene = currentScene();
      const imported = [];
      try {
        const status = node('small');
        row.append(status);
        for (const input of inputs) {
          const file = await prepareImport(input, request, message => { status.textContent = message; });
          if (!valid(file)) throw new Error('Elige imágenes o videos compatibles.');
          const asset = await addMedia(file);
          library.set(asset.id, asset);
          imported.push(asset.id);
        }
        if (scene !== currentScene()) throw new Error('Cambió la escena. Añade los archivos desde la biblioteca.');
        for (const key of imported) source.playlist.push(key);
        if (imported.length) {
          if (appendBatch) appendBatch(imported);
          else assign(imported[0]);
        }
      } catch (error) { notifyUser(error.message); }
      finally { refresh(); }
    };
    files.onchange = () => ingest([...files.files]);
    const drop = node('div','Arrastra imágenes aquí o haz clic y pega con Ctrl+V');
    drop.className = 'media-drop';
    drop.tabIndex = 0;
    drop.onclick = () => drop.focus();
    drop.ondragover = event => { event.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = drop.onpaste = event => {
      event.preventDefault();
      event.stopPropagation();
      drop.classList.remove('over');
      const images = [...(event.clipboardData ?? event.dataTransfer).files].filter(file => file.type.startsWith('image/'));
      if (images.length) void ingest(images);
      else drop.textContent = 'Selecciona una imagen local o copia la imagen al portapapeles.';
    };
    parent.append(drop);
    row.append(files, button('+ Archivos', () => files.click()), button('+ Ventana o pestaña', async () => {
      const key = 'capture:' + crypto.randomUUID();
      const scene = currentScene();
      await connect(key);
      if (scene !== currentScene()) return disconnect(key);
      append(key);
    }));
    const available = [...library.values()].filter(asset => valid(asset) && !source.playlist.includes(asset.id));
    if (available.length) row.append(choice([['','+ Desde biblioteca…'], ...available.map(a => [a.id, a.name])], '', key => { if (key) append(key); }));
    const key = selected;
    if (source.playlist.includes(key)) {
      row.append(button('Vista privada', () => preview(key)));
      tabs.controls(row, key, captures.get(key));
      if (key.startsWith('capture:')) row.append(captures.has(key) ? button('Desconectar', () => disconnect(key)) :
        button('Reconectar', async () => { await connect(key); refresh(); }));
    }
    parent.append(row);
  }

  const focus = new WeakMap();
  const thumbnails = new Map();
  function addPresenter(scene,step) {
    const source = add(scene,undefined,true);
    focus.set(step,source.id);
    refresh();
    document.querySelector('#ep-widgets')?.scrollIntoView({block:'nearest'});
  }
  function presentationEditor(parent,source,cue,step) {
    const panel = node('section');
    panel.className = 'deck';
    const keys = [cue.key,...(cue.steps ?? [])];
    const heading = node('div');
    heading.className = 'deck-title';
    heading.append(node('strong','Multimedia Presenter'),node('small',keys.length+' en lista'));
    const modes = node('div');
    modes.className = 'deck-modes';
    for (const [mode,label] of [['manual','Manual'],['auto','Automático']]) {
      const option = button(label, () => { cue.mode = mode; refresh(); });
      option.setAttribute('aria-pressed',(cue.mode ?? 'manual') === mode);
      modes.append(option);
    }
    panel.append(heading,modes);
    if (cue.mode === 'auto') {
      const time = node('input');
      Object.assign(time,{type:'number',min:'1',max:'3600',step:'1',value:cue.seconds ?? 5});
      time.onchange = () => {
        cue.seconds = Math.max(1,Math.min(3600,Math.round(Number(time.value)||5)));
        time.value = cue.seconds;
        save();
      };
      panel.append(field('Segundos por recurso',time),node('small','Al terminar se mantiene el último recurso.'));
    } else panel.append(node('small','Usa ← y → en Guion para cambiar de recurso.'));
    const list = node('ol');
    const update = () => {
      if (keys.length) {
        cue.key = keys[0];
        cue.steps = keys.slice(1);
      } else delete step.multimedia[source.id];
      refresh();
    };
    const titles=keys.map((_,i)=>cue.titles?.[i]??'');
    keys.forEach((key,index) => {
      const line = node('li');
      const label = button('', () => preview(key));
      label.className = 'deck-preview';
      label.title = 'Vista privada · '+name(key);
      const asset = library.get(key);
      if (asset?.file && asset.type.startsWith('image/')) {
        if (!thumbnails.has(key)) thumbnails.set(key,URL.createObjectURL(asset.file));
        const img = node('img');
        img.loading = 'lazy';
        img.alt = '';
        img.src = thumbnails.get(key);
        label.append(img);
      }
      label.append(node('span',name(key)));
      line.append(node('b', String(index+1).padStart(2,'0')),label);
      for (const [symbol,title,offset] of [['↑','Subir',-1],['↓','Bajar',1],['×','Quitar paso',0]]) {
        const control = button(symbol, async () => {
          if (!offset && !await confirmAction('¿Quitar este paso de la presentación?')) return;
          keys.splice(index,1);
          const [titleText]=titles.splice(index,1);
          if (offset) titles.splice(index+offset,0,titleText);
          cue.titles=titles;
          if (offset) keys.splice(index+offset,0,key);
          update();
        });
        control.disabled = index+offset < 0 || index+offset >= keys.length;
        control.title = title;
        control.setAttribute('aria-label',title+' · '+(index+1));
        line.append(control);
      }
      const caption=node('input');
      caption.maxLength=120;
      caption.placeholder='Título en pantalla (opcional)';
      caption.setAttribute('aria-label','Título del recurso '+(index+1));
      caption.value=titles[index];
      caption.style.gridColumn='2 / -1';
      caption.oninput=()=>{titles[index]=caption.value;cue.titles=titles;save();};
      line.append(caption);
      list.append(line);
    });
    const append = choice([['','+ Añadir paso…'],...contents(source)],'',key => {
      if (key) { keys.push(key); update(); }
    });
    append.setAttribute('aria-label','Añadir recurso a la presentación');
    panel.append(list,append);
    parent.append(panel);
  }
  let closePreview;
  function closeEditor() {
    for (const url of thumbnails.values()) URL.revokeObjectURL(url);
    thumbnails.clear();
    closePreview?.();
    closePreview = undefined;
  }
  function editor(parent, scene, step, history) {
    if (!document.getElementById('episodes').open) return;
    const widgets = layers(scene);
    const header = node('div');
    header.append(node('strong', 'Multimedia'), button('+ Widget', () => {
      const created = add(scene);
      focus.set(step, created.id);
      refresh();
    }), button('+ Multimedia Presenter', () => addPresenter(scene,step)));
    parent.append(header);
    if (!widgets.length) parent.append(node('small', 'Añade un widget para elegir contenido sin cambiar la escena al aire.'));
    for (const id of Object.keys(step.multimedia ?? {})) {
      if (!widgets.some(w => w.id === id)) parent.append(button('Quitar referencia a widget ausente', async () => {
        if (!await confirmAction('¿Quitar la referencia al widget ausente?')) return;
        delete step.multimedia[id]; refresh();
      }));
    }
    if (!widgets.length) return;
    const source = widgets.find(s => s.id === focus.get(step)) ??
      widgets.find(s => step.multimedia?.[s.id]) ?? widgets[0];
    const tabs = node('div');
    tabs.className = 'widget-tabs';
    for (const item of widgets) {
      const tab = button(item.name, () => { focus.set(step, item.id); refresh(); });
      tab.setAttribute('aria-pressed', item === source);
      tabs.append(tab);
    }
    parent.append(tabs);
    const body = node('section');
    body.className = 'widget-editor';
    const controls = node('section');
    body.append(controls);
    parent.append(body);
    closePreview = segmentPreview({ parent: body, scene, source, history, drawLayer, load, liveSources, applyFrame,
      layers: scene === currentScene() ? sources : scene.layers });
    {
      const cue = step.multimedia?.[source.id] ?? { key: '', fade: true, autoplay: true };
      const set = key => {
        step.multimedia ??= {};
        if (key) step.multimedia[source.id] = { ...cue, key, steps:source.playlist.includes(key) ? cue.steps : [],
          titles:cue.titles && source.playlist.includes(key)?[key===cue.key?cue.titles[0]:'',...cue.titles.slice(1)]:undefined };
        else delete step.multimedia[source.id];
        save();
      };
      const options = [['','Mantener contenido'], ['hide','Ocultar y silenciar'], ['pause','Pausar video'], ['resume','Reanudar video'], ...contents(source)];
      if (!options.some(([key]) => key === cue.key)) options.push([cue.key,'Recurso ausente']);
      const menu = choice(options, cue.key, key => { set(key); refresh(); });
      menu.className = 'widget-resource';
      const deck = source.presenter || cue.presenter || cue.steps?.length;
      controls.append(field(deck ? 'Primer recurso' : 'Contenido del segmento', menu));
      const appendBatch = keys => {
        const list = source.playlist.includes(cue.key) ? [cue.key,...(cue.steps ?? []),...keys] : keys;
        (step.multimedia ??= {})[source.id] = { ...cue, presenter:true, key:list[0], steps:list.slice(1) };
      };
      imports(controls, source, deck ? key => appendBatch([key]) : set, cue.key, deck ? appendBatch : null);
      if (deck && !source.playlist.includes(cue.key)) controls.append(node('small','Añade varias imágenes o videos para preparar la presentación en orden.'));
      if (source.playlist.includes(cue.key)) {
        const row = node('div');
        row.append(field('Entrada multimedia', choice([['fade','Fundido · 400 ms'],['cut','Corte']], cue.fade ? 'fade' : 'cut',
          value => { cue.fade = value === 'fade'; save(); })));
        if (library.get(cue.key)?.type.startsWith('video/')) row.append(field('Video', choice([['play','Reproducir'],['stop','Empezar en pausa']],
          cue.autoplay === false ? 'stop' : 'play', value => { cue.autoplay = value === 'play'; save(); })));
        row.className = 'actions';
        controls.append(row);
        if (deck) presentationEditor(controls,source,cue,step);
        else controls.append(button('Usar Multimedia Presenter', () => { cue.presenter = true; refresh(); }));
      }
      const actions = node('div');
      actions.className = 'widget-actions';
      if (cue.key !== 'hide') actions.append(button('Ocultar en este segmento', () => { set('hide'); refresh(); }));
      if (cue.key) actions.append(button('Quitar acción', async () => { if (!await confirmAction('¿Quitar esta acción del segmento?')) return; set(''); refresh(); }));
      const remove = button('Eliminar de la escena', () => removeWidget(scene, source));
      remove.className = 'remove-widget';
      actions.append(remove);
      controls.append(actions);
    }
  }
  function scenePanel() {
    const panel = document.getElementById('scene-widgets');
    panel.replaceChildren(button('+ Multimedia en esta escena', () => add(currentScene())));
    for (const source of live()) {
      geometry(panel, source, currentScene());
      panel.append(button('Eliminar ' + source.name, () => removeWidget(currentScene(), source)));
    }
  }
  function transport(parent, source) {
    if (tabs.linked(source.currentKey)) parent.append(button('Ir a pestaña', () => tabs.focus(source.currentKey)));
    if (source.media instanceof HTMLVideoElement && !source.media.srcObject) {
      parent.append(button('−5 s', () => { source.media.currentTime = Math.max(0, source.media.currentTime - 5); }),
        button('Reproducir / pausar', () => source.media.paused ? source.media.play() : source.media.pause()));
    }
    if (source.media) parent.append(button('Ocultar y silenciar', () => { clear(source); refresh(); parent.replaceChildren(); }));
  }
  const selection = new Map();
  function controls(source) {
    const panel = document.getElementById('multimedia-controls');
    panel.hidden = source.kind !== 'multimedia';
    panel.replaceChildren();
    if (panel.hidden) return;
    const keys = source.playlist;
    const key = keys.find(k => k === selection.get(source.id)) ?? source.currentKey ?? keys[0];
    panel.append(node('strong', source.currentKey ? 'En pantalla · ' + name(source.currentKey) : 'Multimedia · Sin mostrar'));
    if (keys.length) panel.append(field('Recurso preparado', choice(contents(source), key, next => {
      selection.set(source.id, next); controls(source);
    })));
    imports(panel, source, next => selection.set(source.id, next), key);
    if (!keys.length) return;
    const show = async next => {
      const scene = currentScene();
      const request = {};
      requests.set(source, request);
      const task = await prepare(scene, { multimedia: { [source.id]: { key: next, fade: true } } });
      try {
        if (currentScene() !== scene || !sources.includes(source) || requests.get(source) !== request) return;
        selection.set(source.id, next);
        task.commit();
      } finally { task.dispose(); }
    };
    const i = keys.indexOf(source.currentKey);
    const row = node('div');
    if (i > 0) row.append(button('Anterior', () => show(keys[i - 1])));
    row.append(button('Mostrar', () => show(key)));
    if (i + 1 < keys.length) row.append(button('Siguiente', () => show(keys[i + 1])));
    row.append(button('Quitar de la lista', async () => {
      if (!await confirmAction('¿Quitar este recurso? Los segmentos que lo usen necesitarán otra selección.')) return;
      if (source.currentKey === key) clear(source);
      keys.splice(keys.indexOf(key), 1);
      if (captures.has(key)) disconnect(key);
      refresh();
    }));
    panel.append(row);
    const player = node('div');
    transport(player, source);
    panel.append(player);
  }
  function playback(panel) {
    for (const source of live()) if (source.media) {
      const row = node('div');
      row.className = 'actions';
      row.append(node('small', source.name + ' · ' + name(source.currentKey)));
      transport(row, source);
      panel.append(row);
    }
  }
  return { add, addPresenter, editor, closeEditor, removeWidget, scenePanel, controls, prepare, playback,
    load, connect, apply, clear, connected: key => captures.get(key)?.getVideoTracks()[0]?.readyState === 'live',
    get captureCount() { return captures.size; },
    releaseCaptures() {
      for (const key of captures.keys()) disconnect(key, false);
    },
    pauseInactive() {
      for (const s of liveSources.values()) if (s.kind === 'multimedia' && !active(s)) {
        requests.delete(s);
        if (s.media?.srcObject) clear(s);
        else s.media?.pause?.();
      }
    },
    remove(source) {
      selection.delete(source.id);
      for (const key of source.playlist) if (captures.has(key)) {
        const shared = [...scenes.values()].some(scene => layers(scene).some(s => s.id !== source.id && s.playlist.includes(key)));
        if (!shared) disconnect(key);
      }
      clearFade(liveSources.get(source.id) ?? source);
    }
  };
}
