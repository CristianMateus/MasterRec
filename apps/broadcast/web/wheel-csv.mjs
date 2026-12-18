import { formatTime } from './stream-tools-state.mjs';

const headings = ['objetivo', 'descripcion', 'minutero'];
const normalize = text => text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Quoted fields can contain the delimiter, doubled quotes or multiple lines.
function records(text, separator) {
  const rows = [];
  let row = [], value = '', quoted = false, closed = false, line = 1, start = 1;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? '\n';
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (char === '"') { quoted = false; closed = true; }
      else { value += char; if (char === '\n') line++; }
    } else if (char === separator || char === '\n') {
      row.push(value.trim());
      value = '';
      closed = false;
      if (char === '\n') {
        if (row.some(Boolean)) rows.push({ cells: row, line: start });
        row = [];
        start = ++line;
      }
    } else if (!closed && char === '"' && !value.trim()) {
      value = '';
      quoted = true;
    } else if (closed && !/\s/.test(char)) {
      throw new Error('Fila ' + line + '. Revisa las comillas y el separador.');
    } else value += char;
  }
  if (quoted) throw new Error('Fila ' + start + '. Falta cerrar las comillas.');
  return rows;
}

function timer(value, line) {
  if (!value) return 0;
  if (/^\d{1,4}:[0-5]\d$/.test(value)) {
    const [minutes, seconds] = value.split(':').map(Number);
    return minutes * 60 + seconds;
  }
  if (/^\d+(?:[.,]\d+)?$/.test(value)) {
    const seconds = Math.round(Number(value.replace(',', '.')) * 60);
    if (seconds < 600000) return seconds;
  }
  throw new Error('Fila ' + line + '. Usa minutos, MM:SS o deja el minutero vacío.');
}

// Only expose an explicit web destination. Never resolve relative paths against Broadcast.
export function guideURL(value) {
  if (typeof value !== 'string' || !/^https?:\/\/[^/\s\\]/i.test(value) || /[\x00-\x20\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url : null;
  } catch { return null; }
}

export function parseWheelCSV(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimStart();
  if (text.includes('\0')) throw new Error('Guarda el CSV como texto UTF-8.');
  const first = text.split('\n', 1)[0];
  const separator = first.includes(';') ? ';' : ',';
  const [header, ...rows] = records(text, separator);
  const keys = header?.cells.map(normalize) ?? [];
  const link = keys.indexOf('url');
  const prize = keys.indexOf('premio');
  if (keys.length !== headings.length + Number(link >= 0) + Number(prize >= 0) || !headings.every(key => keys.includes(key))) {
    throw new Error('La primera fila debe contener objetivo, descripción y minutero. URL y premio son opcionales.');
  }
  const [title, description, time] = headings.map(key => keys.indexOf(key));
  const options = rows.map(({ cells, line }) => {
    while (cells.length < keys.length && !headings.includes(keys[cells.length])) cells.push('');
    if (cells.length !== keys.length) {
      const count = {3:'tres',4:'cuatro',5:'cinco'}[keys.length];
      throw new Error('Fila ' + line + '. Se esperan ' + count + ' columnas. Encierra en comillas los textos con separadores.');
    }
    const url = cells[link] ? guideURL(cells[link]) : null;
    if (cells[link] && !url) throw new Error('Fila ' + line + '. URL inválida. Usa https:// o http:// sin credenciales, o deja la celda vacía.');
    const name = cells[title].replace(/\s*\n\s*/g, ' ');
    if (!name) throw new Error('Fila ' + line + '. Falta el objetivo.');
    const entry = { name, description: cells[description], seconds: timer(cells[time], line) };
    if (url) entry.url = url.href;
    if (cells[prize]) entry.prize = cells[prize].replace(/\s*\n\s*/g, ' ');
    return entry;
  });
  if (options.length < 2) throw new Error('El CSV debe incluir al menos dos objetivos.');
  return options;
}

export function optionLine({ name, seconds }) {
  const suffix = seconds || /\s\|\s*\d{1,4}:[0-5]\d$/.test(name);
  return name + (suffix ? ' | ' + formatTime(seconds) : '');
}

export function attachDescriptions(entries, saved) {
  if (!saved?.length) return;
  const byName = new Map();
  for (const { name, description, url, prize } of saved) {
    if (!byName.has(name)) byName.set(name, { items: [], next: 0 });
    byName.get(name).items.push({ description, url, prize });
  }
  for (const entry of entries) {
    const group = byName.get(entry.name);
    if (!group) continue;
    const details = group.items[group.next++];
    entry.description = details?.description ?? '';
    if (details?.url) entry.url = details.url;
    if (details?.prize) entry.prize = details.prize;
  }
}

export async function readWheelFile(file) {
  const bytes = await file.arrayBuffer();
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder('windows-1252').decode(bytes); }
  return parseWheelCSV(text);
}
