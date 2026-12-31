import assert from 'node:assert/strict';
import { openPanel as openAvatarPanel } from '../../avatar-screen/test-navigation.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-plaza-walk-'));
const broadcastURL = 'http://127.0.0.1:24980';
const avatarURL = 'http://127.0.0.1:24981';
const env = {
  ...process.env, MASTERREC_BROADCAST_PORT: '24980', AVATAR_STUDIO_PORT: '24981',
  MASTERREC_AVATAR_LINK_PORT: '24981', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder
};
const studio = spawn(process.execPath, ['--import', './tests/direct-provider.mjs', 'server.mjs'], {
  cwd: new URL('../', import.meta.url), env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit', 'ipc']
});
const avatar = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../../avatar-screen/', import.meta.url), env, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit']
});

let browser;
try {
  await Promise.all([[studio, broadcastURL], [avatar, avatarURL]].map(async ([server, url]) => {
    const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
    assert.ok(String(message).includes(url), 'Expected server at ' + url);
  }));
  browser = await chromium.launch({ channel: 'msedge', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(12000);
  const errors = [];
  context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
  await context.route('**/*', route =>
    [broadcastURL, avatarURL].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort());

  const face = await context.newPage();
  await face.goto(avatarURL + '/?pin-controls=1&broadcast=1');
  await face.selectOption('#character', 'potaje');
  await openAvatarPanel(face, 'widgets');
  await face.click('[aria-label="Añadir TV retro"]');
  const page = await context.newPage();
  await page.addInitScript(() => { Math.random = () => 0; });
  // Use the compositor with an isolated canvas. Keep the normal UI for all edits.
  await page.route('**/studio.mjs', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + `
      window.walkSettings = effective => Object.fromEntries([...layouts].map(([format, layout]) => {
        const layers = effective && layout.program
          ? layout.program.layers
          : ordered(format).map(source => ({ source, box: source.boxes[format] }));
        const box = layers.find(({ source, box }) => source.kind === 'avatar' && box.visible)?.box;
        return [format, box?.plazaWalk ?? null];
      }));
      window.walkFrame = (format, frozenInputs) => {
        const layout = layouts.get(format);
        const canvas = document.createElement('canvas');
        canvas.width = layout.resolution.width;
        canvas.height = layout.resolution.height;
        const ctx = canvas.getContext('2d');
        // WebRTC can present a new frame while the previous canvas is encoded.
        // Reuse only the video input, rendering the entire composition twice.
        if (frozenInputs) {
          const drawImage = ctx.drawImage.bind(ctx);
          ctx.drawImage = (input, ...args) => {
            if (input instanceof HTMLVideoElement) {
              if (!frozenInputs.has(input)) {
                const frame = document.createElement('canvas');
                frame.width = input.videoWidth;
                frame.height = input.videoHeight;
                frame.getContext('2d').drawImage(input, 0, 0);
                frozenInputs.set(input, frame);
              }
              input = frozenInputs.get(input);
            }
            drawImage(input, ...args);
          };
        }
        const labels = [];
        const layers = layout.program?.layers ?? ordered(format).map(source => ({ source, box: source.boxes[format] }));
        const avatar = layers.find(({ source, box }) => source.kind === 'avatar' && box.visible);
        const rect = avatar ? plazaPicture(avatar.box, canvas, avatar.source.media) : null;
        const fillText = ctx.fillText.bind(ctx);
        ctx.fillText = (text, x, y, ...rest) => {
          if (['Nora', 'Luna', 'Teo'].includes(text) && rect) {
            const point = ctx.getTransform().transformPoint({ x, y });
            labels.push({
              x: (100 * point.x / canvas.width - rect.x) / rect.w,
              y: (100 * point.y / canvas.height - rect.y) / rect.h
            });
          }
          fillText(text, x, y, ...rest);
        };
        draw(layout, ctx, false);
        return { labels, pixels: frozenInputs ? canvas.toDataURL() : undefined };
      };
    ` });
  });

  await page.goto(broadcastURL);
  const click = selector => page.locator(selector).evaluate(element => element.click());
  const format = value => page.selectOption('#edit-format', value);
  const settings = (effective = false) => page.evaluate(flag => window.walkSettings(flag), effective);
  const edit = page.locator('#plaza-edit-walk');
  const apply = page.locator('#plaza-walk-apply');
  const openPanel = async () => {
    await page.locator('#avatar-controls, #avatar-plaza').evaluateAll(nodes => {
      nodes.forEach(node => { node.open = true; });
    });
  };
  const openEditor = async () => {
    await openPanel();
    if (!await apply.isVisible()) await edit.click();
    await apply.waitFor();
  };
  const setWalk = async (start, end, floor) => {
    await openEditor();
    for (const [key, value] of Object.entries({ start, end, floor })) {
      await page.locator('#plaza-walk-' + key).fill(String(Math.round(value * 100)));
    }
  };
  const connect = async () => {
    await page.click('[data-jump=live-monitor]');
    await page.fill('#live-channel', '@synthetic');
    await page.click('#live-direct-connect');
    await page.click('#live-tts-skip');
    await click('#plaza-h');
    await click('#plaza-v');
    await click('#plaza-names');
    studio.send({ event: 'member', data: { action: 1, user: { id: '3001', nickname: 'Nora' } } });
    await page.waitForFunction(() => ['horizontal', 'vertical'].every(format => window.walkFrame(format).labels.length === 1));
  };

  await page.click('#open-sources');
  await page.click('[data-add=avatar]');
  await page.waitForSelector('#avatar-controls[data-ready=true]');
  assert.deepEqual(await settings(), { horizontal: null, vertical: null });
  await format('horizontal');
  const original = await page.inputValue('#scenes');
  const h = { start: .15, end: .83, floor: .75, sofa: { x: .38, y: .46 } };
  await setWalk(h.start, h.end, h.floor);
  await page.check('#plaza-walk-sofa');
  await page.locator('#plaza-walk-sofa-x').fill('38');
  await page.locator('#plaza-walk-sofa-y').fill('46');
  assert.equal((await settings()).horizontal, null, 'A draft must stay out of program');
  await apply.click();
  assert.deepEqual(await settings(), { horizontal: h, vertical: null });
  await format('vertical');
  await setWalk(.23, .67, .57);
  await page.check('#plaza-walk-tv');
  const guide = page.locator('.plaza-walk-overlay');
  const handle = guide.locator('[data-point="tv"]');
  await handle.scrollIntoViewIfNeeded();
  const [track, television] = await Promise.all([guide.boundingBox(), handle.boundingBox()]);
  assert.ok(track && television);
  await page.mouse.move(television.x + television.width / 2, television.y + television.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + .58 * track.width, track.y + .28 * track.height, { steps: 4 });
  await page.mouse.up();
  await apply.click();
  const v = (await settings()).vertical;
  assert.deepEqual({ start: v.start, end: v.end, floor: v.floor }, { start: .23, end: .67, floor: .57 });
  assert.ok(Math.abs(v.tv.x - .58) < .02 && Math.abs(v.tv.y - .28) < .02, 'Dragging must update the TV point');
  assert.deepEqual(await settings(), { horizontal: h, vertical: v });

  // Compare empty clean renders synchronously so both contain the same avatar video frame.
  const pixelsUnchanged = await page.evaluate(() => {
    const inputs = new Map();
    const before = window.walkFrame('vertical', inputs).pixels;
    document.querySelector('#plaza-edit-walk').click();
    const during = window.walkFrame('vertical', inputs).pixels;
    return inputs.size > 0 && before === during;
  });
  assert.ok(pixelsUnchanged, 'Opening or closing the editor must leave the clean canvas unchanged');
  assert.equal(await guide.count(), 1, 'The guide exists as a separate DOM overlay');
  await page.click('#plaza-rehearse');
  await page.waitForFunction(() => {
    const sample = document.querySelector('.plaza-rehearsal');
    return sample && !sample.hidden && sample.getContext('2d').getImageData(0, 0, sample.width, sample.height).data.some(Boolean);
  });
  await page.check('#plaza-follow');
  await page.check('#plaza-pets');
  await guide.locator('[data-point="sofa"].linked').waitFor();
  await guide.locator('[data-point="tv"].linked').waitFor();
  await face.click('[aria-label="Añadir Gato 1"]');
  await face.click('[aria-label="Añadir Cheems"]');
  await guide.locator('[data-point="cat"].linked').waitFor();
  await guide.locator('[data-point="cheems"].linked').waitFor();
  await face.click('[aria-label="Quitar TV retro"]');
  await guide.locator('[data-point="tv"]').waitFor({ state: 'hidden' });
  await face.click('[aria-label="Añadir TV retro"]');
  await guide.locator('[data-point="tv"].linked').waitFor();
  assert.deepEqual(await settings(), { horizontal: h, vertical: v });
  assert.deepEqual(await page.evaluate(() => window.walkFrame('vertical').labels), []);
  await page.click('#plaza-walk-cancel');
  assert.equal(await page.locator('.plaza-rehearsal').count(), 0);

  await page.waitForFunction(() => JSON.parse(localStorage.getItem('masterrec-broadcast-project'))?.scenes.some(scene =>
    scene.layers.some(layer => layer.boxes?.horizontal?.plazaWalk?.floor === .75 &&
      layer.boxes?.vertical?.plazaWalk?.floor === .57)));
  await page.reload();
  await page.waitForSelector('#avatar-controls[data-ready=true]');
  assert.deepEqual(await settings(), { horizontal: h, vertical: v });
  await connect();
  const atPoint = (await page.waitForFunction(points => Object.entries(points).every(([format, point]) => {
    const [label] = window.walkFrame(format).labels;
    return label && Math.abs(label.x - point.x) < .015 && label.y < point.y;
  }), { horizontal: h.sofa, vertical: v.tv }, { timeout: 18000 }));
  await atPoint.dispose();
  await page.waitForFunction(floors => Object.entries(floors).every(([format, floor]) => {
    const [label] = window.walkFrame(format).labels;
    return label && label.y > floor - .18;
  }), { horizontal: h.floor, vertical: v.floor }, { timeout: 18000 });

  const opening = page.waitForEvent('popup');
  await page.click('.vertical-window:visible');
  const popup = await opening;
  await popup.waitForSelector('canvas', { state: 'attached' });
  await page.click('#new-scene');
  await page.fill('#scene-name', 'QA solo horizontal');
  await page.setChecked('#scene-horizontal', true);
  await page.setChecked('#scene-vertical', false);
  await page.click('#scene-form [type=submit]');
  await page.waitForFunction(() => window.walkSettings(true).vertical?.floor === .57 &&
    window.walkFrame('horizontal').labels.length === 0 && window.walkFrame('vertical').labels.length === 1);
  assert.deepEqual(await settings(true), { horizontal: null, vertical: v });
  await openPanel();
  assert.ok(await edit.isDisabled(), 'No editor target in a scene without Avatar Capture');
  await popup.close();
  await page.waitForFunction(() => window.walkFrame('vertical').labels.length === 0);
  await page.selectOption('#scenes', original);
  await page.waitForFunction(() => window.walkFrame('vertical').labels.length === 1);
  assert.deepEqual(await settings(), { horizontal: h, vertical: v });
  await format('vertical');
  await openEditor();
  await page.click('#plaza-walk-reset');
  await apply.click();
  assert.deepEqual(await settings(), { horizontal: h, vertical: null });
  assert.deepEqual(errors, []);
  console.log('OK paseo: zonas H/V, sofá y TV, salto y regreso, guías privadas, recarga, restaurar y vertical retenida');
} finally {
  await browser?.close();
  studio.kill();
  avatar.kill();
}
