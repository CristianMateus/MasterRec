let panel, threshold, ready;
const channels = new Set();

export function setupPeaks(container, control, prepared) {
  panel = container;
  threshold = control;
  ready = prepared;
}

// Hold the highest reading, then release with 1 dB of hysteresis at the warning boundary.
export function reading(previous, peak, limit, now) {
  const db = 20 * Math.log10(peak);
  const state = db >= 0 ? 'clip' : db >= limit || (previous?.state === 'warn' && db >= limit - 1) ? 'warn' : 'ok';
  if (previous && previous.limit === limit && previous.until > now && previous.db > db) return previous;
  return { db, state, limit, until:now + (state === 'ok' ? 200 : 1500) };
}

export function trackPeak(node, label, source) {
  if (!panel) return;
  const row = document.createElement('div');
  const name = document.createElement('span');
  const value = document.createElement('strong');
  name.textContent = label;
  value.textContent = '…';
  row.append(name, value);
  panel.append(row);
  const channel = { row, name, value, source, peak:0 };
  channels.add(channel);
  let tap;
  ready().then(available => {
    if (channel.ended) return;
    try {
      if (!available) throw Error();
      tap = new AudioWorkletNode(node.context, 'masterrec-peak', {
        numberOfOutputs:0, channelCount:2, channelCountMode:'explicit'
      });
      tap.port.onmessage = ({data}) => { channel.peak = Math.max(channel.peak, data); };
      tap.onprocessorerror = () => { channel.failed = true; };
      node.connect(tap);
    } catch { channel.failed = true; }
  });
  return () => {
    channel.ended = performance.now() + 1700;
    channel.source = null;
    if (tap) {
      try { node.disconnect(tap); } catch { /* Already disconnected by the player. */ }
      tap.port.postMessage('flush');
      setTimeout(() => tap.port.close(), 250);
    }
  };
}

export function updatePeaks() {
  const now = performance.now();
  for (const channel of channels) {
    const { source, row, name, value, peak } = channel;
    if (now >= channel.ended) {
      channels.delete(channel);
      row.remove();
      continue;
    }
    channel.peak = 0;
    if (source?.name && source.name !== name.textContent) name.textContent = source.name;
    if (channel.failed) {
      if (source?.meterElement && source.meter) {
        channel.samples ??= new Float32Array(source.meter.fftSize);
        source.meter.getFloatTimeDomainData(channel.samples);
        source.meterElement.value = channel.samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
      }
      if (value.textContent !== 'Sin medición') value.textContent = 'Sin medición';
      row.removeAttribute('data-level');
      continue;
    }
    if (source?.meterElement && source.meterElement.value !== Math.min(1, peak)) {
      source.meterElement.value = Math.min(1, peak);
    }
    const result = reading(channel.last, peak, threshold(), now);
    channel.last = result;
    const { db, state } = result;
    const prefix = state === 'clip' ? 'Saturación · ' : state === 'warn' ? 'Pico · ' : '';
    const text = prefix + (db === -Infinity ? '−∞' : db < 0 && db > -.05 ? '<0' : db.toFixed(1)) + ' dBFS';
    if (row.dataset.level !== state) row.dataset.level = state;
    if (value.textContent !== text) value.textContent = text;
  }
}
