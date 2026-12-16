export function createVoice({ save, busy }) {
  const el = key => document.getElementById('voice-' + key);
  const auto = el('auto'), effect = el('effect'), warning = el('warning');
  const test = el('test'), review = el('review');
  const noise = el('noise');
  let module, active, holdUntil = 0, lastWarning = '', lastSignal = 0, testSession;
  const config = () => ({ auto: auto.checked, effect: effect.value });
  const db = level => Math.round(20 * Math.log10(Math.max(level, .00001)));
  function show(text, level = '') {
    warning.hidden = !text;
    if (warning.textContent !== text) warning.textContent = text;
    warning.dataset.level = level;
  }
  function warn(text) {
    holdUntil = performance.now() + 5000;
    show(text, 'danger');
    if (lastWarning !== text || performance.now() - lastSignal > 5000) {
      el('history').textContent = new Date().toLocaleTimeString() + ' · ' + text;
    }
    lastSignal = performance.now();
    lastWarning = text;
  }
  function update({ peak, gain, fault }) {
    if (!active) return;
    const cut = Math.max(0, -db(gain));
    const level = peak < .0001 ? 'Silencio' : db(peak) + ' dBFS';
    el('db').textContent = level + (cut ? ' · −' + cut + ' dB' : db(gain) > 0 ? ' · +' + db(gain) + ' dB' : '');
    if (active.track.muted) return warn('Micrófono sin señal');
    if (fault === 'repeat') return warn('Voz repetida · Revisa el micrófono');
    if (fault === 'gap') return warn('Posible corte de voz');
    if (peak >= .98) return warn('Micrófono al límite · Baja la ganancia de entrada');
    if (!auto.checked && peak >= .8) return warn('Voz demasiado alta');
    if (performance.now() < holdUntil) return;
    if (cut >= 2) show('Voz · Reducción de ' + cut + ' dB', 'warn');
    else show(effect.value === 'natural' ? '' : 'Voz · ' + effect.selectedOptions[0].textContent);
  }
  function discard() {
    const current = testSession;
    testSession = null;
    if (current) {
      clearTimeout(current.timer);
      if (current.recorder.state !== 'inactive') current.recorder.stop();
      if (current.connected) current.node.disconnect(current.tap);
      current.tap.stream.getTracks().forEach(t => t.stop());
    }
    review.pause();
    if (review.src) URL.revokeObjectURL(review.src);
    review.removeAttribute('src');
    review.hidden = true;
    test.textContent = 'Probar 5 s';
  }
  function controls() {
    test.disabled = !active || busy();
    if (busy() && (testSession || !review.hidden)) discard();
    if (active && !testSession) el('info').textContent = busy() ? 'Prueba privada disponible al detener las salidas.'
      : 'Prueba privada, solo en memoria. Escúchala con audífonos.';
  }
  test.onclick = () => {
    if (!active || busy()) return;
    if (testSession) { discard(); controls(); return; }
    discard();
    const node = active.node;
    const tap = node.context.createMediaStreamDestination();
    try {
      const recorder = new MediaRecorder(tap.stream);
      const current = { recorder, node, tap };
      testSession = current;
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        if (testSession !== current) return;
        discard();
        if (!busy() && chunks.length) {
          review.src = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
          review.hidden = false;
        }
        controls();
      };
      node.connect(tap);
      current.connected = true;
      recorder.start();
      current.timer = setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, 5000);
      test.textContent = 'Cancelar prueba';
      el('info').textContent = 'Habla durante cinco segundos…';
    } catch {
      discard();
      tap.stream.getTracks().forEach(t => t.stop());
      el('info').textContent = 'No se pudo iniciar la prueba privada.';
    }
  };
  function change() {
    active?.node.port.postMessage(config());
    save();
  }
  auto.onchange = effect.onchange = change;
  noise.onchange = async () => {
    const track = active?.track;
    if (!track) return save();
    noise.disabled = true;
    try {
      await track.applyConstraints({ ...track.getConstraints(), noiseSuppression:noise.checked });
      if (track.getSettings().noiseSuppression === !noise.checked) throw new Error();
      save();
    } catch {
      noise.checked = !noise.checked;
      warn('No se pudo cambiar el filtro de ruido');
    } finally { noise.disabled = false; }
  };
  el('reset').onclick = () => { effect.value = 'natural'; change(); };
  function detach() {
    discard();
    active?.node.port.close();
    active?.node.disconnect();
    active = null;
    holdUntil = 0;
    show('');
    el('db').textContent = 'Sin señal';
    el('info').textContent = 'Activa el micrófono para probar la voz.';
    controls();
  }
  return {
    controls, detach,
    route(source) {
      if (!source?.audible || !source.level) return 'Mic principal apagado';
      if (!active) return 'Mic sin efectos';
      if (active.track.muted || active.track.readyState !== 'live') return 'Mic sin señal';
      return 'Mic: ' + effect.selectedOptions[0].textContent;
    },
    serialize: () => ({ auto: auto.checked, noise:noise.checked }),
    restore(value) {
      auto.checked = value?.auto !== false;
      noise.checked = value?.noise !== false;
    },
    constraints: () => ({ echoCancellation:true, noiseSuppression:noise.checked, autoGainControl:false }),
    async prepare(context) {
      try {
        module ??= context.audioWorklet.addModule('/voice-processor.mjs');
        await module;
        return true;
      } catch { module = null; return false; }
    },
    attach(source) {
      const fallback = () => {
        detach();
        source.audio.disconnect();
        source.audio.connect(source.meter);
        show('Voz sin protección · Reinicia el micrófono', 'danger');
      };
      try {
        const node = new AudioWorkletNode(source.audio.context, 'masterrec-voice', {
          channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1], processorOptions: config()
        });
        active = { node, track:source.stream.getAudioTracks()[0] };
        node.port.onmessage = event => { if (active?.node === node) update(event.data); };
        node.onprocessorerror = () => { if (active?.node === node) fallback(); };
        source.audio.connect(node).connect(source.meter);
        controls();
      } catch { fallback(); }
    },
    ended() { warn('Micrófono desconectado'); }
  };
}
