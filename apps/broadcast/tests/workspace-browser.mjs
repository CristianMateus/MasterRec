import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-workspace-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24884', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24884/);
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const p = await browser.newPage({ permissions: [] });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(10000);
  await p.goto('http://127.0.0.1:24884');
  await p.waitForSelector('#scenes option', { state: 'attached' });
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.click('#open-sources');
  const data = await p.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 250;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#327496';
    ctx.fillRect(0,0,800,250);
    return c.toDataURL().split(',')[1];
  });
  await p.setInputFiles('#media', { name: 'Banner.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await p.waitForSelector('#source-dialog', { state: 'hidden' });
  const frame = p.locator('[data-format=horizontal] .transform');
  const rect = await frame.boundingBox();
  assert.ok(Math.abs(rect.width / rect.height - 3.2) < .02);
  const grip = await frame.locator('[data-handle=se]').boundingBox();
  await p.mouse.move(grip.x + 5, grip.y + 5);
  await p.mouse.down();
  await p.mouse.move(grip.x - 70, grip.y - 24, { steps: 5 });
  await p.mouse.up();
  const after = await frame.boundingBox();
  assert.ok(after.width < rect.width && Math.abs(after.width / after.height - 3.2) < .02);
  // Place a second image over the first. Selecting the lower row must not reorder the stack.
  await p.click('#open-sources');
  await p.setInputFiles('#media', {name:'Encima.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await p.waitForSelector('#source-dialog',{state:'hidden'});
  const layerNames = () => p.locator('#sources .source').allTextContents();
  const stack = await layerNames();
  assert.match(stack[0],/Encima/);
  // The default position of the second image is in the lower right.
  const topInitial = await frame.boundingBox();
  const centerX = topInitial.x + topInitial.width/2;
  const centerY = topInitial.y + topInitial.height/2;
  await p.mouse.move(centerX,centerY);
  await p.mouse.down();
  await p.mouse.move(after.x + after.width/2,after.y + after.height/2,{steps:6});
  await p.mouse.up();
  const topBefore = await frame.boundingBox();
  const scroll = await p.evaluate(() => [scrollX, scrollY]);
  const relativeBox = () => frame.evaluate(el => [el.style.left,el.style.top,el.style.width,el.style.height]);
  const topPosition = await relativeBox();
  await p.locator('#sources .source').filter({hasText:'Banner'}).click();
  // Selecting a row can scroll the viewport. Compare both layers at the same scroll offset.
  await p.evaluate(([x,y]) => window.scrollTo(x,y), scroll);
  const bottomBefore = await frame.boundingBox();
  const x = bottomBefore.x + bottomBefore.width/2, y = bottomBefore.y + bottomBefore.height/2;
  assert.ok(x>topBefore.x && x<topBefore.x+topBefore.width && y>topBefore.y && y<topBefore.y+topBefore.height,
    JSON.stringify({ topBefore, bottomBefore, after, topInitial }));
  await p.mouse.move(x,y);
  await p.mouse.down();
  await p.mouse.move(x+27,y+18,{steps:5});
  await p.mouse.up();
  assert.match(await p.textContent('#sources .source[aria-pressed=true]'),/Banner/);
  assert.ok((await frame.boundingBox()).x > bottomBefore.x+10);
  assert.deepEqual(await layerNames(),stack);
  await p.click('#undo-layout');
  await p.locator('#sources .source').filter({hasText:'Encima'}).click();
  assert.deepEqual(await relativeBox(),topPosition);
  await p.locator('#sources .source').filter({hasText:'Banner'}).click();
  await p.evaluate(()=>window.scrollTo(0,0));
  const beforeAlt = await frame.boundingBox();
  assert.equal(beforeAlt.width, after.width);
  assert.equal(await p.locator('#quick-wheel + #quick-goal + #quick-result').count(),1);
  await p.keyboard.down('Alt');
  const crop = await frame.boundingBox();
  await p.keyboard.up('Alt');
  assert.deepEqual(beforeAlt, crop);
  const bar = p.locator('#setup-nav');
  const apps = await p.locator('.app-launcher').boundingBox();
  assert.ok(apps.y + apps.height <= (await p.locator('.scene-bar').boundingBox()).y);
  const position = () => bar.locator('button').evaluateAll(items => items.map(b => b.getBoundingClientRect().left));
  const initial = await position();
  assert.equal(initial.length, 4);
  for (const id of ['episodes', 'direction', 'stream-tools', 'audio-setup']) {
    const button = bar.locator('[aria-controls="' + id + '"]');
    await button.click();
    await p.waitForSelector('#' + id + '[open]');
    assert.deepEqual(await position(), initial);
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    await button.click();
    await p.waitForSelector('#' + id, { state: 'hidden' });
    await button.click();
    await p.click('#' + id + ' > summary');
    await p.waitForSelector('#' + id, { state: 'hidden' });
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
  }
  await p.click('#setup-nav [aria-controls="episodes"]');
  await p.click('#ep-template');
  await p.fill('#ep-title', 'Inteligencia artificial');
  await p.fill('#ep-script', '¿Cómo reconocemos una predicción fiable?\n• Revisar el contexto.\n• Comparar fuentes.\n'.repeat(6));
  await p.click('#ep-prepare');
  await p.click('#ep-next');
  console.log(folder);
  for (const width of [1366, 1024, 1600]) {
    const height = width === 1600 ? 900 : 768;
    await p.setViewportSize({ width, height });
    await p.click('[data-jump=presenter]');
    await p.waitForTimeout(180);
    await p.screenshot({ path: join(folder, width + '.png') });
    for (const selector of ['.preview .screen', '#ep-notes', '#ep-next']) {
      const area = await p.locator(selector).first().boundingBox();
      assert.ok(area.y >= 0 && area.y + area.height <= height, selector + ' at ' + width + ' ' + JSON.stringify(area));
    }
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth && document.querySelector('#live-rail').scrollWidth <= document.querySelector('#live-rail').clientWidth + 1));
    for (const id of ['sources-panel','preview-controls','mixer-panel','avatar-controls']) {
      await p.click('[data-jump=' + id + ']');
      const target = await p.locator('#' + id).boundingBox();
      assert.ok(target.y >= 0 && target.y < height, id);
    }
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.click('#open-sources');
  await p.click('[data-add=songRequests]');
  const requests = p.locator('#request-list li');
  for (const name of ['Primera', 'Segunda']) {
    await p.fill('#request-title', name);
    await p.fill('#request-form [name=fan]', '@prueba');
    await p.press('#request-title', 'Enter');
  }
  assert.equal(await requests.count(), 2);
  await requests.last().locator('[title=Subir]').click();
  assert.match(await requests.first().textContent(), /Segunda.*@prueba/);
  await requests.first().locator('[title="Marcar como actual"]').click();
  assert.ok(await requests.last().locator('[title=Subir]').isDisabled());
  await requests.first().locator('[title=Terminada]').click();
  assert.equal(await requests.count(), 1);
  await p.click('#request-undo');
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.songRequests?.[0]?.title === 'Segunda');
  await p.reload();
  await p.waitForSelector('#song-requests:not([hidden])');
  await p.click('#song-requests summary');
  assert.equal(await requests.count(), 2);
  assert.match(await requests.first().textContent(), /^Segunda/);
  await requests.first().locator('[title=Quitar]').click();
  await p.click('.studio-question [data-accept]');
  await requests.first().locator('[title=Quitar]').click();
  await p.click('.studio-question [data-accept]');
  assert.equal(await requests.count(), 0);
  await p.click('#open-sources');
  await p.selectOption('#source-scope', 'both');
  await p.click('[data-add=social]');
  assert.equal(await p.inputValue('#social-platform'), 'kick');
  assert.ok(await p.isDisabled('#social-apply'));
  const hasKick = () => p.locator('.program-canvas').evaluateAll(items => items.map(canvas => {
    const vertical = canvas.height > canvas.width;
    const data = canvas.getContext('2d').getImageData(
      canvas.width * (vertical ? .26 : .14) - 3, canvas.height * (vertical ? .12 : .108) - 3, 6, 6).data;
    return data.some((v,i) => i % 4 === 1 && v > 240 && data[i-1] < 110 && data[i+1] < 45);
  }));
  await p.fill('#social-user', 'https://example.org');
  assert.ok(await p.isDisabled('#social-apply'));
  await p.fill('#social-user', 'canal_prueba');
  assert.deepEqual(await hasKick(), [false, false]);
  await p.click('#social-apply');
  await p.waitForTimeout(200);
  assert.deepEqual(await hasKick(), [true, true]);
  assert.equal(await p.inputValue('#social-user'), '@canal_prueba');
  if (process.env.SOCIAL_PREVIEW) {
    const uri = await p.locator('#social-preview').evaluate(canvas => canvas.toDataURL());
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(folder, 'social.png'), Buffer.from(uri.split(',')[1], 'base64'));
  }
  await p.selectOption('#social-platform', 'youtube');
  assert.deepEqual(await hasKick(), [true, true]);
  await p.click('#social-apply');
  await p.waitForTimeout(200);
  assert.deepEqual(await hasKick(), [false, false]);
  await p.click('#undo-layout');
  await p.selectOption('#layer-scope', 'vertical');
  await p.waitForTimeout(200);
  assert.deepEqual(await hasKick(), [false, true]);
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.scenes
    .some(scene => scene.layers.some(l => l.kind === 'social' && l.text === '@canal_prueba' &&
      l.boxes.vertical.socialPlatform === 'kick' && !l.boxes.horizontal.included)));
  await p.reload();
  await p.waitForSelector('#scenes option', { state: 'attached' });
  await p.selectOption('#edit-format', 'vertical');
  await p.locator('#sources .source').filter({hasText:'Redes sociales'}).click();
  assert.equal(await p.inputValue('#social-user'), '@canal_prueba');
  assert.equal(await p.inputValue('#social-platform'), 'kick');
  assert.deepEqual(await hasKick(), [false, true]);
  await p.click('#open-sources');
  await p.click('[data-add=goals]');
  await p.fill('#goal-form [name=title]', 'Rosas de prueba');
  await p.selectOption('#goal-form [name=metric]', 'gifts');
  assert.ok(await p.isDisabled('#goal-form [name=tracking]'));
  await p.click('#goal-form [type=submit]');
  await p.getByRole('button',{name:'+5',exact:true}).click();
  await p.click('#goal-list .primary');
  assert.match(await p.textContent('#goal-list strong'), /5 \/ 5/);
  await p.click('#goal-new');
  await p.fill('#goal-form [name=title]', 'Meta global');
  await p.selectOption('#goal-form [name=scope]', 'global');
  await p.click('#goal-form [type=submit]');
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.goals?.length===2);
  await p.reload();
  await p.waitForFunction(()=>document.querySelectorAll('#goal-list article').length === 2);
  assert.match(await p.textContent('#goal-list strong'), /0 \/ 3/);
  const opened = p.waitForEvent('popup');
  await p.click('.vertical-window:visible');
  const popup = await opened;
  await p.click('#copy-scene');
  await p.fill('#scene-name', 'Solo horizontal');
  await p.setChecked('#scene-horizontal', true);
  await p.setChecked('#scene-vertical', false);
  await p.click('#scene-form [type=submit]');
  await p.waitForFunction(() => document.querySelector('[data-format=vertical] .program-status').textContent.includes('En programa'));
  assert.equal(await p.locator('#goal-list article').count(),1);
  assert.match(await p.textContent('#goal-list strong'), /Meta global/);
  await p.waitForTimeout(750);
  assert.ok(await popup.locator('canvas').evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(canvas.width*.26-3,canvas.height*.12-3,6,6).data;
    return data.some((v,i) => i%4 === 1 && v>240 && data[i-1]<110 && data[i+1]<45);
  }));
  await popup.close();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.kill();
}
