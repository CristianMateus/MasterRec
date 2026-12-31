import { openPanel } from "../../avatar-screen/test-navigation.mjs";
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-neon-'));
const output = process.env.PREVIEW_DIR || folder;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];
async function verify(app, port, test) {
  const server = spawn(process.execPath, ['server.mjs'], {
    cwd: new URL('../../' + app + '/', import.meta.url), windowsHide: true,
    env: { ...process.env, AVATAR_STUDIO_PORT: port, MASTERREC_BROADCAST_PORT: port,
      MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
  });
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw Error(app); })]);
    const url = 'http://127.0.0.1:' + port + '/';
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, permissions: [] });
    page.setDefaultTimeout(9000);
    page.on('pageerror', e => { errors.push(e.message); console.error(e); });
    await page.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
    await page.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Test', 'NotAllowedError'); };
    });
    if (app === 'broadcast') await page.route('**/studio.mjs', async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: await response.text() +
        '\nwindow.holdTest = () => holdProgram(layouts.get("vertical"), currentScene());' });
    });
    await page.goto(url + (app === 'broadcast' ? '' : '?broadcast=1'));
    const save = async (selector, name) => {
      const png = await page.locator(selector).evaluate(c => c.toDataURL().split(',')[1]);
      await writeFile(join(output, name + '.png'), Buffer.from(png, 'base64'));
    };
    await test(page, save);
    await page.close();
  } finally { server.kill(); }
}

try {
  await verify('avatar-screen', '24991', async (page, save) => {
    await page.selectOption('[data-language] >> nth=0', 'en');
    await page.selectOption('#character', 'route');
    await openPanel(page, "settings");
    await page.selectOption('#capture-format', 'landscape');
    await openPanel(page, "character");
    await page.fill('#avatar-size', '70');
    await openPanel(page, "widgets");
    await page.click('[aria-label="Add Neon Sign 1"]');
    await page.fill('[data-neon=text]', '@Luna');
    await page.selectOption('[data-neon=font]', 'mono');
    await page.fill('[data-neon=brightness]', '82');
    await page.fill('[data-neon=thickness]', '5');
    await page.check('[data-neon=pulse]');
    await page.uncheck('[data-neon=frame]');
    await page.fill('#widget-size', '80');
    await page.fill('#widget-x', '12');
    await page.click('#widget-editor-close');
    await page.click('[aria-label="Add Neon Sign 2"]');
    await page.selectOption('[data-neon=preset]', 'blue');
    await page.fill('[data-neon=text]', 'EN DIRECTO');
    await page.fill('#widget-x', '90');
    await page.fill('#widget-size', '85');
    await page.reload();
    await openPanel(page, "widgets");
    await page.click('[aria-label="Edit Neon Sign 1"]');
    assert.equal(await page.inputValue('[data-neon=font]'), 'mono');
    assert.equal(await page.inputValue('[data-neon=brightness]'), '82');
    assert.equal(await page.inputValue('[data-neon=thickness]'), '5');
    assert.ok(await page.isChecked('[data-neon=pulse]'));
    assert.ok(!await page.isChecked('[data-neon=frame]'));
    await page.click('#widget-editor-close');
    await page.click('[aria-label="Edit Neon Sign 2"]');
    assert.equal(await page.inputValue('[data-neon=color]'), '#009fff');
    assert.equal(await page.inputValue('#widget-x'), '90');
    await page.click('#widget-editor-close');
    await page.waitForTimeout(350);
    await save('#stage', 'neon-avatar');
    const result = await page.evaluate(async () => {
      const { drawNeon, neonDefaults } = await import('/neon-sign.mjs');
      const canvas = document.createElement('canvas');
      canvas.width = 800; canvas.height = 240;
      const ctx = canvas.getContext('2d');
      const render = (data, t) => {
        ctx.clearRect(0, 0, 800, 240);
        drawNeon(ctx, { ...neonDefaults, ...data }, 0, 0, 800, 240, t);
      };
      render({ text: '@' + 'M'.repeat(99), thickness: 9 }, 0);
      const pixels = ctx.getImageData(0, 0, 800, 240).data;
      let edge = 0, core = 0, halo = 0;
      for (let y = 0; y < 240; y++) for (let x = 0; x < 800; x++) {
        const a = pixels[(y * 800 + x) * 4 + 3];
        if (!x || !y || x === 799 || y === 239) edge = Math.max(edge, a);
        if (x > 100 && x < 700 && y > 90 && y < 150 && a > 120) core++;
        if (a > 5 && a < 100) halo++;
      }
      render({ power: false }, 0);
      const off = !ctx.getImageData(0, 0, 800, 240).data.some(Boolean);
      render({ preset: 'rgb' }, 0);
      const first = canvas.toDataURL();
      render({ preset: 'rgb' }, 3000);
      const animated = first !== canvas.toDataURL();
      const start = performance.now();
      for (let i = 0; i < 120; i++) render({ pulse: true, preset: 'rgb' }, i * 33);
      ctx.getImageData(0, 0, 1, 1);
      return { edge, core, halo, off, animated, msPerDraw: (performance.now() - start) / 120 };
    });
    console.log(result);
    assert.ok(result.edge <= 2 && result.core && result.halo && result.off && result.animated);
  });
  await verify('broadcast', '24992', async (page, save) => {
    const click = selector => page.locator(selector).evaluate(el => el.click());
    const format = key => page.selectOption('#edit-format', key, { force: true });
    const visible = (h, v) => page.waitForFunction(expected => ['horizontal','vertical'].every((key,i) => {
      const c = document.querySelector('[data-format=' + key + '] .program-canvas');
      const p = c.getContext('2d').getImageData(0, 0, c.width, c.height * .35).data;
      let count = 0;
      for (let j = 0; j < p.length; j += 16) if (p[j] > 150 && p[j] > p[j+1] + 60) count++;
      return (count > 20) === expected[i];
    }), [h, v]);
    await page.waitForFunction(() => window.holdTest);
    await click('#open-sources');
    await click('[data-add=neon]');
    await visible(true, true);
    await page.selectOption('#layer-scope','horizontal',{force:true});
    await visible(true, false);
    await page.selectOption('#layer-scope','vertical',{force:true});
    await visible(false, true);
    await page.selectOption('#layer-scope','both',{force:true});
    await format('horizontal');
    for (const [preset, ink] of Object.entries({ blue: '#009fff', purple: '#a34aff', red: '#ff2639', warm: '#ffdcac', pink: '#ff2799' })) {
      await page.selectOption('[data-neon=preset]', preset, { force: true });
      assert.equal(await page.inputValue('[data-neon=color]'), ink);
    }
    await page.locator('[data-neon=text]').evaluate(el => { el.value = '@Luna'; el.dispatchEvent(new Event('input')); });
    await format('vertical');
    assert.equal(await page.inputValue('[data-neon=text]'), '@usuario');
    await page.waitForTimeout(450);
    await page.reload();
    await page.waitForFunction(() => window.holdTest);
    await click('#sources .source');
    await format('horizontal');
    assert.equal(await page.inputValue('[data-neon=text]'), '@Luna');
    await visible(true, true);
    await page.evaluate(() => window.holdTest());
    await format('vertical');
    await click('[data-neon=power]');
    await format('horizontal');
    await click('[data-neon=power]');
    await visible(false, true);
    await click('[data-neon=power]');
    await click('#open-sources');
    await click('[data-add=neon]');
    await format('horizontal');
    await page.selectOption('[data-neon=preset]', 'purple', {force:true});
    await page.locator('[data-neon=text]').evaluate(el => { el.value = 'ON AIR'; el.dispatchEvent(new Event('input')); });
    await page.locator('[data-geometry=y]').evaluate(el => { el.value = '72'; el.dispatchEvent(new Event('change')); });
    await page.waitForTimeout(300);
    await save('[data-format=horizontal] .program-canvas', 'neon-broadcast');
    await save('[data-format=vertical] .program-canvas', 'neon-held');
    assert.equal(await page.locator('#sources .source').count(), 2);
  });
  assert.deepEqual(errors, []);
  console.log(output);
} finally { await browser.close(); }
