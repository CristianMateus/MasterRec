export function safeBase(value) {
  const base = String(value ?? '').normalize('NFC')
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '')
    .replace(/\.(mkv|mp4|webm)$/i, '').replace(/(?:[-_ ]+(horizontal|vertical))?[-_ ]+raw$/i, '')
    .replace(/^[. ]+|[. ]+$/g, '');
  const text = Array.from(base).slice(0, 100).join('').trim() || 'Episodio';
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(text) ? '_' + text : text;
}

export function recordingName(base, format, take = 1) {
  return safeBase(base) + (take > 1 ? ' (' + take + ')' : '') + '_' + format + '_raw.mkv';
}
