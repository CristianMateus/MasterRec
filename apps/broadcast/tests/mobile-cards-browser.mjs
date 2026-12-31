import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 220 }, deviceScaleFactor: 2 });
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html',
      body: '<body style="margin:0;background:#53443c"><canvas width="780" height="440" style="width:390px"></canvas>' });
    if (!/^\/[\w-]+\.mjs$/.test(path)) return route.abort();
    await route.fulfill({ contentType: 'text/javascript', body: await readFile(new URL('../web' + path, import.meta.url)) });
  });
  await page.goto('http://localhost/');
  const result = await page.evaluate(async () => {
    const { createSpokenChat } = await import('./spoken-chat.mjs');
    const { createSongCard } = await import('./song-bars.mjs');
    const { fitText } = await import('./chat-widget.mjs');
    const chat = createSpokenChat();
    const draw = createSongCard(fitText);
    const ctx = document.querySelector('canvas').getContext('2d');
    const bars = [16, 34, 24, 42, 18];
    const rows = [], labels = [];
    const image = ctx.drawImage.bind(ctx), text = ctx.fillText.bind(ctx);
    ctx.drawImage = (canvas,x,y,w,h) => { rows.push([x,y,w,h]); image(canvas,x,y,w,h); };
    ctx.fillText = (value,x,y,...rest) => {
      labels.push([value, rest.length, ctx.getTransform().a * ctx.measureText(value).width]);
      text(value,x,y,...rest);
    };
    chat.push({name:'Luna'}, '¡Me saludas, por favor!');
    chat.push({name:'Nico'}, '¡Hola!');
    chat.draw(ctx, 4, 8, 412, 158);
    draw(ctx, 422, 8, 354, 80, {title:'You Fool',artist:'Leroy Mafia'}, bars);
    chat.draw(ctx, 4, 184, 412, 242);
    draw(ctx, 422, 184, 354, 112, {title:'🎧 Una canción con un título muy largo',artist:'Artista'}, bars);
    draw(ctx, 422, 310, 354, 112, {title:'Sin artista',artist:''}, bars);
    const counts = [];
    ctx.save();
    ctx.translate(1000, 0);
    const current = {title:'Ahora',artist:'Artista'};
    for (const [width,height] of [[614,140],[842,192]]) {
      for (const next of ['Sigue · Primera', 'Sigue · Segunda', '']) {
        const start = labels.length;
        draw(ctx, 0, 0, width, height, current, bars, [next,'Petición · Tema'].filter(Boolean));
        const lines = labels.splice(start).map(([text]) => text);
        if (lines.join('|') !== ['Ahora','Artista',next,'Petición · Tema'].filter(Boolean).join('|')) throw Error('Siguiente incorrecta');
      }
    }
    for (let i = 0; i < 6; i++) chat.push({name: 'Ana'}, 'Mensaje ' + i);
    for (const history of [0, 1, 2, 3, 4, 99, 0]) {
      const start = rows.length;
      chat.draw(ctx, 0, 0, 412, 500, history);
      const batch = rows.splice(start);
      counts.push(batch.length);
      if (batch.some(([,y,,h]) => y + h > 500.001)) throw Error('History overflow');
    }
    ctx.restore();
    return { counts, rows, labels, scale: ctx.getTransform().a };
  });
  assert.equal(result.rows.length, 4);
  assert.deepEqual(result.counts, [1,2,3,4,5,5,1]);
  for (const [x,y,w,h] of result.rows) assert.ok(x+w <= 416 && y+h <= (y < 180 ? 166 : 426));
  assert.equal(result.rows[0][2], result.rows[1][2]);
  assert.equal(result.scale, 1);
  assert.ok(result.labels.every(([,extra,width]) => !extra && width < 354));
  assert.ok(result.labels[2][0].endsWith('…'));
  assert.equal(result.labels.at(-1)[0], 'Sin artista');
  if (process.argv[2]) await page.screenshot({path:process.argv[2]});
  console.log('Mobile cards OK');
} finally { await browser.close(); }
