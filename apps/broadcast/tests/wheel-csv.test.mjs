import test from 'node:test';
import assert from 'node:assert/strict';
import { parseWheelCSV, readWheelFile, attachDescriptions, optionLine } from '../web/wheel-csv.mjs';
import { parseChallenges, startChallenge } from '../web/stream-tools-state.mjs';

test('handles Excel separators, BOM, reordered headings, escaped quotes and multiline descriptions', () => {
  const rows = parseWheelCSV('\uFEFFMinutero;OBJETIVO;Descripción\r\n2,5;Uno;"Primera; ""prueba""\r\ndos"\r\n;Dos;\r\n');
  assert.deepEqual(rows, [
    { name: 'Uno', description: 'Primera; "prueba"\ndos', seconds: 150 },
    { name: 'Dos', description: '', seconds: 0 }
  ]);
});

test('CSV replacement keeps duplicate tickets, descriptions and timers aligned', () => {
  const rows = parseWheelCSV('objetivo,descripcion,minutero\nA,,5\nA,"B, C",02:30\nD | 04:00,Sin reloj,0');
  const entries = parseChallenges(rows.map(optionLine).join('\n'));
  attachDescriptions(entries, rows);
  assert.deepEqual(entries, rows);
  const goal = startChallenge(entries[1], ['horizontal'], 500);
  assert.equal(goal.description, 'B, C');
  assert.equal(goal.end, 150500);
});

test('rejects invalid CSV before returning a partial replacement', () => {
  const header = 'objetivo,descripción,minutero\n';
  assert.throws(() => parseWheelCSV('titulo,descripcion,minutero'), /primera fila/);
  assert.throws(() => parseWheelCSV(header + 'Uno,,1'), /dos objetivos/);
  assert.throws(() => parseWheelCSV(header + 'Uno,,1\n,b,2'), /Fila 3/);
  assert.throws(() => parseWheelCSV(header + 'Uno,,1\nDos,b,4:60'), /Fila 3/);
  assert.throws(() => parseWheelCSV(header + 'Uno,,1\nDos,b,4,5'), /tres columnas/);
  assert.throws(() => parseWheelCSV(header + 'Uno,"abierto,5'), /comillas/);
});

test('optional URL follows its ticket and supports both header layouts', () => {
  const items = parseWheelCSV('URL;minutero;objetivo;descripción\nhttps://example.org/uno;1;A;Primera\n;2;A;Segunda');
  const entries = parseChallenges(items.map(optionLine).join('\n'));
  attachDescriptions(entries, items);
  assert.deepEqual(entries, items);
  const rows = parseWheelCSV('objetivo,descripcion,minutero,URL\nA,,2,"https://example.org/a,b"\nB,,0');
  assert.equal(rows[0].url, 'https://example.org/a,b');
  assert.equal(rows[1].url, undefined);
});

test('a guide must be a full web URL without credentials', () => {
  for (const bad of ['javascript:alert(1)', 'file:///test', '/relative', 'https://', 'https://user:pass@example.org', 'data:text/html']) {
    assert.throws(() => parseWheelCSV('objetivo,descripcion,minutero,URL\nA,,0,\nB,,1,' + bad), /Fila 3. URL inválida/);
  }
});

test('premio opcional con comas, filas duplicadas, URL y orden flexible', () => {
  const rows = parseWheelCSV('objetivo,descripcion,minutero,premio,URL\nA,,1,"10 mil dólares, un carro",https://example.org/a\nA,,2,Un yate\nB,,0');
  const entries = parseChallenges(rows.map(optionLine).join('\n'));
  attachDescriptions(entries,rows);
  assert.deepEqual(entries,rows);
  assert.equal(startChallenge(entries[0],['vertical'],0).prize,'10 mil dólares, un carro');
  assert.equal(entries[1].prize,'Un yate');
  assert.equal(entries[2].prize,undefined);
  assert.equal(parseWheelCSV('PREMIO;objetivo;minutero;descripción\nUna moto;A;2;\n;B;1;')[0].prize,'Una moto');
  assert.throws(()=>parseWheelCSV('premio,objetivo,minutero,descripcion,premio\nA,B,1,,C\nA,B,1,,C'),/primera fila/);
});

test('accepts local Windows CSV files with accented names', async () => {
  const bytes = Buffer.from('objetivo,descripción,minutero\nCafé,,1\nTé,,', 'latin1');
  const rows = await readWheelFile(new Blob([bytes]));
  assert.equal(rows[1].name, 'Té');
});
