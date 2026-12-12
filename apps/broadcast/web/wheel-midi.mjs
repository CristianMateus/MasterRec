// Standard MIDI files contain events, not samples. Read metrical type 0/1
// tracks, merge their tempo maps and synthesize a short polyphonic cue.
export function midiNotes(bytes, duration = 3.3) {
  const view = new DataView(bytes);
  let pos = 0, end = view.byteLength;
  const invalid = () => { throw new Error('MIDI incompleto o incompatible. Usa un archivo MIDI tipo 0 o 1.'); };
  function read(size = 1) {
    if (pos + size > end) invalid();
    let value = 0;
    while (size--) value = value * 256 + view.getUint8(pos++);
    return value;
  }
  function variable() {
    let value = 0;
    for (let i = 0; i < 4; i++) {
      const byte = read();
      value = value * 128 + (byte & 127);
      if (byte < 128) return value;
    }
    invalid();
  }
  if (read(4) !== 0x4d546864) invalid(); // MThd
  const header = read(4);
  if (header < 6 || read(2) > 1) invalid();
  const tracks = read(2), division = read(2);
  if (!tracks || !division || division >= 32768) invalid();
  pos = 8 + header;
  const events = [];
  for (let track = 0; track < tracks; track++) {
    end = view.byteLength;
    if (read(4) !== 0x4d54726b) invalid(); // MTrk
    const length = read(4);
    end = pos + length;
    if (end > view.byteLength) invalid();
    let tick = 0, status = 0;
    while (pos < end) {
      tick += variable();
      const first = read();
      if (first >= 128) status = first;
      else { if (!status) invalid(); pos--; }
      if (status === 255 || status === 240 || status === 247) {
        const type = status === 255 ? read() : -1;
        const size = variable();
        if (type === 81 && size === 3) {
          const tempo = read(3);
          if (!tempo) invalid();
          events.push({ tick, tempo });
        } else pos += size;
        if (pos > end) invalid();
        status = 0;
      } else {
        const kind = status >> 4;
        if (kind >= 15) invalid();
        const key = read(), value = kind === 12 || kind === 13 ? 0 : read();
        if (key > 127 || value > 127) invalid();
        if (kind === 8 || kind === 9) events.push({ tick, channel: status & 15, key, velocity: kind === 9 ? value : 0 });
      }
      if (events.length > 100000) throw new Error('Demasiados eventos. Usa un MIDI más corto.');
    }
  }
  const notes = [], pressed = new Map();
  let tick = 0, tempo = 500000, time = 0, offset;
  for (const event of events.sort((a, b) => a.tick - b.tick)) {
    time += (event.tick - tick) * tempo / division / 1e6;
    tick = event.tick;
    if (event.tempo) { tempo = event.tempo; continue; }
    if (event.velocity) offset ??= time;
    if (offset === undefined) continue;
    const start = time - offset;
    if (start >= duration) break;
    const id = event.channel * 128 + event.key;
    const previous = pressed.get(id);
    if (previous) previous.end = Math.min(duration, Math.max(previous.start + .04, start));
    if (event.velocity) {
      const note = { start, end: duration, key: event.key, velocity: event.velocity };
      notes.push(note);
      pressed.set(id, note);
      if (notes.length > 512) throw new Error('El MIDI tiene demasiadas notas para un efecto corto.');
    } else pressed.delete(id);
  }
  if (!notes.length) throw new Error('No se encontraron notas en el MIDI.');
  return notes;
}

export async function synthesize(notes) {
  const context = new OfflineAudioContext(1, Math.ceil(Math.max(...notes.map(note => note.end)) * 44100), 44100);
  for (const { key, velocity, start, end } of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 440 * 2 ** ((key - 69) / 12);
    oscillator.type = 'triangle';
    const attack = Math.min(.008, (end - start) / 3);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(velocity / 127, start + attack);
    gain.gain.setTargetAtTime(0, Math.max(start + attack, end - .04), .008);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end);
  }
  const buffer = await context.startRendering();
  const data = buffer.getChannelData(0);
  let peak = .01;
  for (const sample of data) peak = Math.max(peak, Math.abs(sample));
  for (let i = 0; i < data.length; i++) data[i] *= .65 / peak;
  return buffer;
}
