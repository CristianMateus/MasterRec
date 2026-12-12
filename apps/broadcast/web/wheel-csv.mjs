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

export function parseWheelCSV(raw) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimStart();
  if (text.includes('\0')) throw new Error('Guarda el CSV como texto UTF-8.');
  const first = text.split('\n', 1)[0];
  const separator = first.includes(';') ? ';' : ',';
  const [header, ...rows] = records(text, separator);
  const keys = header?.cells.map(normalize) ?? [];
  if (keys.length !== 3 || !headings.every(key => keys.includes(key))) {
    throw new Error('La primera fila debe contener objetivo, descripción y minutero.');
  }
  const [title, description, time] = headings.map(key => keys.indexOf(key));
  const options = rows.map(({ cells, line }) => {
    if (cells.length !== 3) throw new Error('Fila ' + line + '. Se esperan tres columnas. Encierra en comillas los textos con separadores.');
    const name = cells[title].replace(/\s*\n\s*/g, ' ');
    if (!name) throw new Error('Fila ' + line + '. Falta el objetivo.');
    return { name, description: cells[description], seconds: timer(cells[time], line) };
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
  for (const { name, description } of saved) {
    if (!byName.has(name)) byName.set(name, { items: [], next: 0 });
    byName.get(name).items.push(description);
  }
  for (const entry of entries) {
    const group = byName.get(entry.name);
    if (group) entry.description = group.items[group.next++] ?? '';
  }
}

export async function readWheelFile(file) {
  const bytes = await file.arrayBuffer();
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder('windows-1252').decode(bytes); }
  return parseWheelCSV(text);
}
