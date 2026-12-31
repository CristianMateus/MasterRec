import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-jar-'));
const port = '24987';
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: port, MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error('server'); })]);
  browser = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error); });
  await page.route('**/studio.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() +
      '\nwindow.jarTest = { coinJar, currentScene, layouts, draw, ordered };' });
  });
  await page.route('**/api/tiktok/chat', route => route.abort());
  await page.addInitScript(() => {
    const original = window.fetch;
    window.fetch = (url, options) => {
      if (url !== '/api/tiktok/chat') return original(url, options);
      return Promise.resolve(new Response(new ReadableStream({ start(controller) {
        window.sendTest = packet => controller.enqueue(new TextEncoder().encode(JSON.stringify(packet) + '\n'));
        window.sendTest({ state: 'connected', room: 'a' });
      } })));
    };
  });
  await page.goto('http://127.0.0.1:' + port);
  await page.waitForFunction(() => window.jarTest);
  const click = selector => page.locator(selector).evaluate(element => element.click());
  const ledger = () => page.evaluate(() => JSON.parse(localStorage.getItem('masterrec-coin-jar-v1')));
  const connect = () => page.evaluate(() => {
    document.querySelector('#live-channel').value = '@synthetic';
    document.querySelector('#live-direct-connect').click();
  });
  const send = async (id, coins, expected) => {
    await page.evaluate(([eventId,totalCoins]) => window.sendTest({ gift: {
      type:'tiktok', room:'a', name:'Luna', giftName:'Rosa', count:3, eventId,totalCoins
    } }), [id,coins]);
    await page.waitForFunction(value => document.querySelector('#jar-status').textContent.startsWith(value+' /'), expected);
  };
  const visible = (h,v) => page.waitForFunction(expected => ['horizontal','vertical'].every((key,index) => {
    const canvas = document.querySelector('[data-format='+key+'] .program-canvas');
    const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let count = 0;
    for (let i=0; i<pixels.length; i+=16)
      if (pixels[i]===98 && pixels[i+1]===245 && pixels[i+2]===220) count++;
    return (count>10) === expected[index];
  }),[h,v]);
  const widgets = process.argv.includes('--widgets');
  const checkWidgets = async (key, held) => {
    const kinds = await page.evaluate(([key, held]) => {
      const { layouts, ordered } = window.jarTest;
      const layers = held ? layouts.get(key).program.layers :
        ordered(key).map(source => ({ source, box:source.boxes[key] }));
      return layers.filter(l => l.box.visible).map(l => l.source.kind);
    }, [key, held]);
    for (const kind of ['chat', 'neon', 'coinJar'])
      assert.equal(kinds.filter(k => k === kind).length, 1, key + ' ' + kind);
  };
  const measure = async label => {
    if (!widgets) return;
    const timings = await page.evaluate(async () => {
      const { layouts, draw } = window.jarTest;
      const targets = ['horizontal', 'vertical'].map(key => {
        const canvas = document.createElement('canvas');
        canvas.width = key === 'horizontal' ? 640 : 360;
        canvas.height = key === 'horizontal' ? 360 : 640;
        return [layouts.get(key), canvas.getContext('2d')];
      });
      const samples = [];
      for (let i = 0; i < 100; i++) {
        await new Promise(requestAnimationFrame);
        const start = performance.now();
        for (const [layout, context] of targets) draw(layout, context, false);
        if (i >= 10) samples.push(performance.now() - start);
      }
      samples.sort((a,b) => a-b);
      return [samples[45], samples[85]];
    });
    console.log(label, 'H+V canvas median/p95 ms', timings);
  };
  await measure('base');
  if (widgets) {
    for (const kind of ['chat', 'neon']) {
      await click('#open-sources');
      await click('[data-add=' + kind + ']');
      await page.waitForFunction(k => window.jarTest.currentScene().layers.some(l => l.kind === k), kind);
      await page.keyboard.press('Escape');
    }
  }
  await click('#open-sources');
  await click('[data-add=coinJar]');
  await page.waitForFunction(() => !document.querySelector('#jar-options').hidden);
  assert.match(await page.textContent('#jar-connection'),/Conecta TikTok/);
  assert.equal(await page.inputValue('#jar-goal'),'50');
  await page.selectOption('#layer-scope','horizontal',{force:true});
  await visible(true,false);
  await page.selectOption('#layer-scope','vertical',{force:true});
  await visible(false,true);
  await page.selectOption('#layer-scope','both',{force:true});
  await visible(true,true);
  const format = key => page.selectOption('#edit-format',key,{force:true});
  await format('horizontal');
  await page.locator('#jar-title').evaluate(el => { el.value='META H'; el.dispatchEvent(new Event('change')); });
  await format('vertical');
  assert.equal(await page.inputValue('#jar-title'),'MONEDAS');
  await format('horizontal');
  assert.equal(await page.inputValue('#jar-title'),'META H');
  await page.locator('#jar-goal').evaluate(el => { el.value='800'; el.dispatchEvent(new Event('change')); });
  await connect();
  await page.waitForFunction(() => document.querySelector('#jar-connection').textContent.includes('Cargando'));
  await send('one',null,'0');
  await page.evaluate(() => {
    window.sendTest({ catalog:0 });
  });
  await page.waitForFunction(() => document.querySelector('#jar-connection').textContent.includes('Sin precios'));
  await page.evaluate(() => {
    window.sendTest({ catalog:172 });
    window.sendTest({ credit:{room:'a',eventId:'one',totalCoins:540} });
  });
  await page.waitForFunction(() => document.querySelector('#jar-status').textContent.startsWith('540 /'));
  assert.match(await page.textContent('#jar-connection'),/172 regalos/);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1050);
  const capture = async name => {
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width=480; canvas.height=616;
      window.jarTest.coinJar.draw(canvas.getContext('2d'),{},0,0,480,616);
      return canvas.toDataURL().split(',')[1];
    });
    await writeFile(join(folder,name+'.png'), Buffer.from(png,'base64'));
  };
  await capture('progress');
  await click('#jar-sample');
  await click('#jar-finish');
  await page.waitForTimeout(420);
  await capture('goal');
  assert.equal((await ledger()).general,'540');
  await page.waitForFunction(() => localStorage.getItem('masterrec-broadcast-project')?.includes('META H'));
  await page.reload();
  await page.waitForFunction(() => window.jarTest);
  await visible(true,true);
  assert.equal(await page.inputValue('#jar-goal'),'800');
  await connect();
  await send('one',540,'540');
  await send('two',410,'950');
  if (widgets) {
    await checkWidgets('horizontal', false);
    await checkWidgets('vertical', false);
    await page.evaluate(() => window.sendTest({ comment: {
      name:'Luna', message:'Prueba de composición', id:'direct:1:1'
    } }));
    await page.waitForFunction(() => document.querySelector('#tts-messages').textContent.includes('Prueba de composición'));
  }
  await measure('chat + neon + jar');
  await page.keyboard.press('Escape');
  // An inactive preview can keep its last pixels without holding a program.
  const opened = page.waitForEvent('popup');
  await click('[data-format=vertical] .vertical-window');
  const projector = await opened;
  await projector.waitForFunction(() => {
    const canvas = document.querySelector('canvas');
    return canvas && canvas.height > canvas.width;
  });
  await click('#new-scene');
  await page.fill('#scene-name','Solo H');
  await click('#scene-vertical');
  await page.locator('#scene-form').evaluate(form => form.requestSubmit());
  await page.waitForFunction(() => window.jarTest.currentScene().name === 'Solo H');
  await page.waitForFunction(() => window.jarTest.layouts.get('vertical').program?.layers
    .some(layer => layer.source.kind === 'coinJar' && layer.box.visible));
  // Observe the balance on the actual output, independent of other animations.
  await projector.evaluate(() => {
    const ctx = document.querySelector('canvas').getContext('2d');
    const original = ctx.fillText;
    ctx.fillText = function(text, ...args) {
      original.call(this, text, ...args);
      if (/^\d+ \/ 800\b/.test(text)) window.jarText = text;
    };
  });
  await projector.waitForFunction(() => window.jarText?.startsWith('950 /'));
  assert.equal(await page.evaluate(() => window.jarTest.ordered('horizontal').some(s => s.kind === 'coinJar')), false);
  await send('three',50,'1000');
  await projector.waitForFunction(() => window.jarText?.startsWith('1000 /'));
  if (widgets) await checkWidgets('vertical', true);
  await measure('held V');
  await projector.close();
  await page.evaluate(() => window.sendTest({state:'connected',room:'b'}));
  await page.waitForFunction(() => document.querySelector('#jar-status').textContent.startsWith('0 /'));
  assert.equal((await ledger()).general,'1000');
  await click('#live-direct-connect');
  assert.match(await page.textContent('#jar-connection'),/Conecta TikTok/);
  await page.locator('#jar-mode').evaluate(el => { el.value='general'; el.dispatchEvent(new Event('change')); });
  for (const ok of [false,true]) {
    page.once('dialog',dialog => ok ? dialog.accept() : dialog.dismiss());
    await click('#jar-reset');
    assert.equal((await ledger()).general,ok ? '0' : '1000');
  }
  assert.deepEqual(errors,[]);
  console.log('OK Coin Jar',folder);
} finally {
  await browser?.close();
  server.kill();
}
