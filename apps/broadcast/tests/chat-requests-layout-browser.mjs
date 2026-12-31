import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage();
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname;
    if (!/^\/[\w-]+\.(html|mjs)$/.test(path)) return route.abort();
    const source = await readFile(new URL('../web' + path, import.meta.url), 'utf8');
    const html = path.endsWith('.html');
    await route.fulfill({ contentType: html ? 'text/html; charset=utf-8' : 'text/javascript',
      body: html ? source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '') : source });
  });
  await page.goto('http://localhost/index.html');
  const result = await page.evaluate(async () => {
    const { createChatWidget } = await import('./chat-widget.mjs');
    const { createSongRequests } = await import('./song-requests.mjs');
    const queue = createSongRequests(document.querySelector('#song-requests'), () => {});
    queue.restore([]);
    const speech = [];
    const widget = createChatWidget({ messagesChanged() {}, messageReceived(item) {
      if (!queue.receive(item)) speech.push(item.message);
    } });
    for (const send of [widget.live, widget.kick]) {
      for (const message of ['/musica:Mud', '/music:Phill collins', '/cancion:Till the bell tows',
        '/music: ', '/CANCIÓN: “ ”', '/music:"Mud', 'Hola']) {
        for (let i = 0; i < 2; i++) send({ name: 'Luna', message });
      }
    }
    const canvas = new OffscreenCanvas(640,400).getContext('2d');
    const drawn = [];
    canvas.fillText = text => drawn.push(text);
    queue.draw(canvas,0,0,640,400,0);
    queue.restore(JSON.parse(JSON.stringify(queue.serialize())));
    queue.draw(canvas,0,0,640,400,0);
    if (drawn.length) throw Error('Se mostró una petición pendiente');
    const song = {title:'Actual',artist:'Artista'};
    if (queue.displayLines(song,1,'').join('')) throw Error('Pendiente visible en Ahora suena');
    const saved = queue.serialize();
    queue.restore([...saved,{title:'Confirmada',artist:'Artista',fan:'Ana',confirmed:true}]);
    queue.draw(canvas,0,0,640,400,0);
    if (!drawn.includes('Confirmada') || drawn.includes('Mud') || !drawn.includes('Artista  ·  Pidió Ana'))
      throw Error('El widget no separa las peticiones aprobadas');
    if (!queue.displayLines(song,1,'').join('').includes('Confirmada')) throw Error('Falta la petición');
    queue.setUpcoming([{title:'Confirmada',artist:'Artista'}]);
    if (queue.displayLines(song,3,'').length !== 1) throw Error('Petición duplicada en Sigue');
    queue.setUpcoming([{title:'A'},{title:'B'},{title:'C'}]);
    const content = document.querySelector('#song-content');
    if (queue.displayLines(song,1,'').join('|') !== 'Sigue · A|Petición · Confirmada · Pidió Ana') throw Error('Orden combinado');
    content.value = 'youtube';
    content.onchange();
    for (const n of [0,1,2,3]) {
      const lines = queue.displayLines(song,n,'Mi cola');
      if (lines.length !== n || (n && lines[0] !== 'Mi cola · A')) throw Error('Cantidad de filas incorrecta');
    }
    if (queue.playback({title:'Confirmada',artist:'Otra'}) || queue.serialize().length !== 7) throw Error('Artista distinto');
    for (let i=0;i<3;i++) if (queue.playback({title:'confirmada',artist:'ARTISTA'}) !== 'Ana') throw Error('Se perdió el solicitante');
    if (queue.serialize().length !== 6) throw Error('No se retiró exactamente una petición');
    drawn.length = 0;
    queue.draw(canvas,0,0,640,400,0);
    if (drawn.length) throw Error('Lista independiente no vacía');
    queue.setUpcoming([]);
    if (queue.displayLines(song,1,'').length) throw Error('Sin cola debe ocultarse Sigue');
    queue.restore(saved);
    const sample = ['Hola 👋', 'Un mensaje largo con varias palabras y emojis 👩🏽‍💻 para comprobar el ajuste', 'Uno\nDos'];
    widget.rehearse(sample.map((message, i) => ({ name: 'Autor' + i, message, type: 'kick' })));
    const proto = OffscreenCanvasRenderingContext2D.prototype;
    const { fillText, roundRect } = proto;
    const layouts = [];
    for (const [w, h] of [[640, 400], [360, 640]]) {
      const labels = [], rows = [];
      proto.fillText = function(text, x, y) {
        labels.push({ text, x, y, width: this.measureText(text).width });
        fillText.call(this, text, x, y);
      };
      proto.roundRect = function(x, y, width, height, r) {
        if (x === 0) rows.push({ y, height });
        roundRect.call(this, x, y, width, height, r);
      };
      widget.draw(new OffscreenCanvas(w,h).getContext('2d'), 0, 0, w, h, {}, true);
      layouts.push({ w, h, labels, rows });
    }
    return { speech, layouts, titles: queue.serialize().map(item => item.title) };
  });
  const titles = ['Mud', 'Phill collins', 'Till the bell tows'];
  assert.deepEqual(result.titles, [...titles, ...titles]);
  assert.deepEqual(result.speech, ['Hola', 'Hola']);
  for (const { w, h, labels, rows } of result.layouts) {
    const size = Math.round(w / 22);
    assert.equal(rows.length, 3);
    assert.ok(rows.every(({y,height}, i) => y >= 0 && y + height <= (rows[i-1]?.y ?? h)));
    assert.ok(labels.every(label => label.x + label.width < w - size * 1.5));
    assert.equal(labels.map(l => l.text).join(' '),
      'Autor2 Uno Dos Autor1 Un mensaje largo con varias palabras y emojis 👩🏽‍💻 para comprobar el ajuste Autor0 Hola 👋');
    const before = Math.ceil(size * 2.42);
    assert.ok(rows[2].height < before);
    console.log(w, h, 'fila corta (px)', before, '→', rows[2].height);
  }
} finally {
  await browser.close();
}
