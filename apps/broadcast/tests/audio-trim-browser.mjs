import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-trim-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24963', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
const wav = Buffer.from('524946462400000057415645666d74201000000001000100401f0000803e0000020010006461746100000000','hex');
const samples = Buffer.alloc(80000);
for (let i = 0; i < 40000; i++) samples.writeInt16LE(Math.round(6000 * Math.sin(i/7) * Math.sin(i/1700)), i*2);
wav.writeUInt32LE(samples.length+36,4);
wav.writeUInt32LE(samples.length,40);
const file = { name:'prueba.wav', mimeType:'audio/wav', buffer:Buffer.concat([wav,samples]) };
let browser;
try {
  await Promise.race([once(server.stdout,'data'), once(server,'exit').then(()=>{throw Error('Port busy');})]);
  browser = await chromium.launch({channel:'msedge', args:['--mute-audio']});
  const p = await browser.newPage({permissions:[]});
  p.setDefaultTimeout(6500);
  const errors = [];
  p.on('pageerror', e=>{ errors.push(e.message); console.error(e.message); });
  await p.addInitScript(() => {
    window.starts = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function(...args) {
      starts.push([this.buffer.duration,...args]);
      return start.apply(this,args);
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function() {
      if (this.src.startsWith('blob:')) window.lastMedia = this;
      return play.call(this);
    };
  });
  await p.goto('http://127.0.0.1:24963');
  await p.waitForSelector('#scenes option',{state:'attached'});
  const click = selector => p.locator(selector).first().evaluate(b=>b.click());
  const dialog = p.locator('#audio-trim-dialog');
  const fields = dialog.locator('input');
  async function edit(selector, start, end, initial = 5) {
    console.log(selector);
    await click(selector);
    await fields.first().waitFor();
    assert.equal(+await fields.last().inputValue(),initial);
    await fields.first().focus();
    await fields.first().fill(String(start));
    await fields.last().focus();
    await fields.last().fill(String(end));
    await fields.last().blur();
    assert.equal(await dialog.locator('output').textContent(),(end-start).toFixed(3)+' s');
    if (start === 3.5) {
      await dialog.getByText('Escuchar en privado').click();
      assert.deepEqual(await p.evaluate(()=>starts.at(-1).slice(-2)),[start,end-start]);
      await dialog.screenshot({path:join(folder,'editor.png')});
    }
    await dialog.getByText('Aplicar recorte').click();
    await dialog.waitFor({state:'detached'});
  }
  for (const prefix of ['wheel','gift','follower']) {
    await p.setInputFiles('#'+prefix+'-sound-file',file);
    await edit('#'+prefix+'-listen + .audio-trim',3.5,4.25,3.3);
    const count = await p.evaluate(()=>starts.length);
    await click('#'+prefix+'-listen');
    await p.waitForFunction(count=>starts.length>count,count);
    assert.deepEqual(await p.evaluate(()=>starts.at(-1).slice(-2)),[3.5,.75]);
  }
  await click('#add-sound');
  await p.setInputFiles('#sound-file',file);
  await edit('#sound-slots .audio-trim',1,2);
  await click('[data-sound=preview]');
  await p.waitForFunction(()=>starts.at(-1)[0]===1);
  await p.setInputFiles('#music-file',[file,{...file,name:'segunda.wav'}]);
  await edit('#music-list .audio-trim',2,2.5);
  await click('#music-play');
  await p.waitForFunction(()=>window.lastMedia?.currentTime>=2);
  await p.waitForFunction(()=>document.querySelector('#music-track').textContent==='segunda.wav');
  await click('#music-play');
  await click('#open-sources');
  await p.setInputFiles('#media',file);
  await edit('#mixer .audio-trim',1.25,1.75);
  await click('#mixer .actions button');
  await p.waitForFunction(()=>lastMedia.tagName==='AUDIO' && lastMedia.currentTime>=1.25 && !lastMedia.paused);
  await p.waitForFunction(()=>lastMedia.paused);
  assert.ok(Math.abs(await p.evaluate(()=>lastMedia.currentTime)-1.75)<.15);
  await click('#mixer .actions button:nth-child(2)');
  await p.evaluate(()=>{
    window.loops = 0;
    lastMedia.addEventListener('seeked',()=>{ if (Math.abs(lastMedia.currentTime-1.25)<.12) loops++; });
  });
  await click('#mixer .actions button');
  await p.waitForFunction(()=>loops>=3);
  await click('#mixer .actions button');
  assert.ok(await p.evaluate(()=>lastMedia.paused && lastMedia.currentTime>=1.24 && lastMedia.currentTime<1.9));
  await click('#rename-scene');
  await p.setInputFiles('#intro-file',file);
  await edit('#scene-dialog .audio-trim',.5,2.5);
  const id = await p.inputValue('#scene-intro-track');
  await click('#scene-form [type=submit]');
  await p.click('#setup-nav [aria-controls=episodes]');
  await p.click('#ep-new');
  await p.click('#ep-shared > summary');
  await p.selectOption('#ep-music',id);
  await edit('#ep-music + .audio-trim',1,3);
  await click('#ec-add');
  await p.selectOption('#ec-library',id);
  await click('#ec-use');
  await edit('#ec-inspector .audio-trim',2,4);
  await p.waitForFunction(()=>localStorage.getItem('masterrec-broadcast-project')?.includes('"start":2,"end":4'));
  await p.reload();
  await p.waitForSelector('#scenes option',{state:'attached'});
  const data = await p.evaluate(async()=> (await import('./project-store.mjs')).loadProject());
  const scene = data.scenes.find(s=>s.id===data.sceneId);
  const part = data.episodes.flatMap(e=>e.steps).find(s=>s.music===id);
  assert.deepEqual([scene.streamTools.wheelTrim,data.giftSound.giftTrim,data.followerSound.followerTrim],
    Array(3).fill({start:3.5,end:4.25}));
  assert.deepEqual(data.sounds.slots[0].trim,{start:1,end:2});
  assert.deepEqual(scene.music.tracks[0].trim,{start:2,end:2.5});
  assert.deepEqual(scene.layers.find(s=>s.kind==='audio').trim,{start:1.25,end:1.75});
  assert.deepEqual(scene.introOptions.trim,{start:.5,end:2.5});
  assert.deepEqual(part.musicTrim,{start:1,end:3});
  assert.deepEqual(part.content.find(c=>c.kind==='music').files[0].trim,{start:2,end:4});
  await click('#sound-slots .audio-trim');
  await fields.first().waitFor();
  assert.equal(+await fields.first().inputValue(),1);
  await dialog.getByText('Restablecer audio completo').click();
  assert.equal(+await fields.last().inputValue(),5);
  await p.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  assert.equal(await p.textContent('#sound-slots .audio-trim'),'Recortado');
  await click('#sound-slots .audio-trim');
  const canvas=dialog.locator('canvas');
  await canvas.waitFor();
  const box=await canvas.boundingBox();
  await p.mouse.move(box.x+box.width*.21,box.y+50);
  await p.mouse.down();
  await p.mouse.move(box.x+box.width*.105,box.y+50,{steps:5});
  await p.mouse.up();
  assert.ok(Math.abs(+await fields.first().inputValue()-.47)<.04);
  await dialog.getByText('Restablecer audio completo').click();
  await dialog.getByText('Aplicar recorte').click();
  await p.waitForFunction(()=>!JSON.parse(localStorage.getItem('masterrec-broadcast-project')).sounds.slots[0].trim);
  assert.deepEqual(errors,[]);
  console.log('OK',folder);
} finally {
  await browser?.close();
  server.kill();
}
