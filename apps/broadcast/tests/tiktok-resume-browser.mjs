// Synthetic LIVE pages and two independent Edge profiles. Never open a public LIVE.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(),'masterrec-s08-'));
const cwd = fileURLToPath(new URL('../',import.meta.url));
const extension = join(cwd,'tab-extension');
const url = 'http://127.0.0.1:24987';
let server, studio, reader, page, live, kick, music;
async function startStudio() {
  server = spawn(process.execPath,['server.mjs'],{cwd,windowsHide:true,stdio:['ignore','pipe','inherit'],
    env:{...process.env,MASTERREC_BROADCAST_PORT:'24987',MASTERREC_LOGS:folder,MASTERREC_RECORDINGS:folder}});
  const [line] = await Promise.race([once(server.stdout,'data'),once(server,'exit')]);
  assert.ok(String(line).includes(url));
  studio = await chromium.launchPersistentContext(join(folder,'studio'),{
    headless:true,channel:'msedge',permissions:[],args:['--mute-audio']});
  page = studio.pages()[0];
  await page.addInitScript(()=>{
    window.readerOpens=[];
    window.open=target=>window.readerOpens.push(target);
  });
  await page.goto(url);
  await page.evaluate(()=>document.querySelector('#live-monitor').open=true);
}
async function stopStudio() {
  await studio?.close();
  if (server && server.exitCode===null && !server.killed) {
    const exited=once(server,'exit');
    server.kill();
    await exited;
  }
}
async function startReader(profile='reader',channel='fixture') {
  reader=await chromium.launchPersistentContext(join(folder,profile),{
    headless:true,channel:'msedge',permissions:[],
    args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  live = reader.pages()[0];
  await live.route('**/*',route=>route.fulfill({contentType:'text/html',
    body:'<div data-e2e="chat-message"><b data-e2e="user-name">Ana</b><span data-e2e="message-text">Historial</span></div>'}));
  await live.goto('https://www.tiktok.com/@'+channel+'/live');
  kick = await reader.newPage();
  await kick.route('**/*',route=>route.fulfill({contentType:'text/html',
    body:'<div id="chatroom-messages"><div data-index="0"><button title="Eva"></button><span class="chat-entry-content">Historial</span></div></div>'}));
  await kick.goto('https://kick.com/es/popout/'+channel+'/chat');
  music = await reader.newPage();
  await music.route('**/*',route=>route.fulfill({contentType:'text/html',
    body:'<ytmusic-player-bar><div class="title">Metadato</div></ytmusic-player-bar><video></video>'}));
  await music.goto('https://music.youtube.com/');
  await music.evaluate(async()=>{
    const video=document.querySelector('video'), canvas=document.createElement('canvas');
    video.srcObject=canvas.captureStream(5);
    video.muted=true;
    const timer=setInterval(()=>canvas.getContext('2d').fillRect(0,0,4,4),200);
    try { await video.play(); } finally { clearInterval(timer); }
  });
}
async function pair(service,tab) {
  await page.evaluate(id=>document.querySelector('#'+id+'-pair').click(),service);
  await page.waitForFunction(id=>!!document.querySelector('#'+id+'-code').value,service);
  const code = await page.inputValue('#'+service+'-code');
  const worker = reader.serviceWorkers()[0] ?? await reader.waitForEvent('serviceworker');
  const popup = await reader.newPage();
  await popup.goto(new URL('popup.html',worker.url()).href);
  await tab.bringToFront();
  await popup.evaluate(value=>{
    document.querySelector('input').value=value;
    document.querySelector('form').requestSubmit();
  },code);
  await popup.waitForFunction(()=>document.querySelector('form').hidden);
  await popup.close();
  assert.ok(await worker.evaluate(async id=>{
    const item=await liveCredential(id);
    return item.privateKey.extractable===false && item.privateKey.type==='private';
  },service==='song'?'music':service));
}
async function receiveOthers(text) {
  await page.waitForFunction(()=>document.querySelector('#kick-info').textContent.includes('vínculo guardado'));
  await kick.evaluate(value=>document.querySelector('span').textContent=value,text);
  await page.waitForFunction(value=>document.querySelector('#kick-recent').textContent.includes(value),text);
  assert.doesNotMatch(await page.textContent('#kick-recent'),/Historial/);
  await music.evaluate(value=>document.querySelector('.title').textContent=value,text);
  await page.waitForFunction(value=>document.querySelector('#song-info').textContent===value,text);
  assert.ok(await page.isChecked('#song-auto'));
  assert.equal(await page.inputValue('#song-code'),'');
  assert.equal(await page.inputValue('#kick-code'),'');
}
async function receive(text) {
  await receiveOthers(text);
  await page.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('vínculo guardado'));
  await live.evaluate(value=>document.querySelector('span').textContent=value,text);
  await page.waitForFunction(value=>document.querySelector('#live-recent').textContent.includes(value),text);
  assert.doesNotMatch(await page.textContent('#live-recent'),/Historial/);
  assert.equal(await page.inputValue('#live-code'),'');
  assert.equal(await page.inputValue('#quick-voice'),'off');
  console.log('OK',text);
}
async function testRequests() {
  const post=(tab,text)=>tab.evaluate(value=>document.querySelector('span').textContent=value,text);
  const toggle=id=>page.evaluate(id=>document.getElementById(id).click(),id);
  const rows=page.locator('#request-list li span');
  await page.evaluate(()=>{
    document.querySelector('#request-title').value='Manual';
    document.querySelector('#request-form').requestSubmit();
    document.querySelector('#request-list [title="Marcar como actual"]').click();
    document.querySelector('#request-title').value='Borrador';
  });
  await post(live,'-musica:cancion:"Amanecer"');
  await page.waitForFunction(()=>document.querySelector('#request-count').textContent==='2');
  await music.evaluate(()=>{
    document.body.insertAdjacentHTML('beforeend','<ytmusic-player-queue><ytmusic-player-queue-item selected><span class="song-title"></span></ytmusic-player-queue-item><ytmusic-player-queue-item><span class="song-title">Siguiente</span></ytmusic-player-queue-item></ytmusic-player-queue>');
    document.querySelector('.song-title').textContent=document.querySelector('.title').textContent;
  });
  await toggle('request-auto');
  await page.waitForFunction(()=>document.querySelector('#request-list li')?.textContent==='Siguiente');
  await post(kick,'-musica:cancion:"Noche"');
  await page.waitForFunction(()=>document.querySelector('#request-chat-status').textContent.includes('3 en la cola'));
  assert.equal(await page.textContent('#request-list'),'Siguiente');
  await toggle('request-auto');
  assert.deepEqual(await rows.allTextContents(),['Suena · Manual','Amanecer · Pidió Ana','Noche · Pidió Eva']);
  assert.equal(await page.inputValue('#request-title'),'Borrador');
  await toggle('request-undo');
  assert.deepEqual(await rows.allTextContents(),['Manual','Amanecer · Pidió Ana','Noche · Pidió Eva']);
  await toggle('request-chat');
  await post(kick,'-musica:cancion:"Pausada"');
  await page.waitForFunction(()=>document.querySelector('#kick-recent').textContent.includes('Pausada'));
  await toggle('request-chat');
  await post(live,'-musica:cancion:"   "');
  await page.waitForFunction(()=>document.querySelector('#live-recent').textContent.includes('-musica:cancion:" "'));
  await post(live,'-musica:cancion:"Amanecer"');
  await post(kick,'-musica:cancion:"Noche"');
  await page.waitForTimeout(650);
  assert.equal(await rows.count(),3);
  assert.equal(await page.textContent('#song-info'),'Primera autorización');
  console.log('OK · TikTok y Kick, cola vinculada, moderación, borrador y duplicados');
}
async function waiting() {
  await page.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('abre TikTok'));
}
try {
  await startStudio();
  await startReader();
  await pair('live',live);
  await pair('kick',kick);
  await page.evaluate(()=>document.querySelector('#song-auto').click());
  await pair('song',music);
  await receive('Primera autorización');
  await testRequests();
  for (const id of ['kick','song','live']) assert.ok(await page.isDisabled('#'+id+'-connect'));
  await reader.close();
  await waiting();
  await page.waitForFunction(()=>document.querySelector('#kick-info').textContent.includes('abre el chat') &&
    document.querySelector('#song-info').textContent.includes('abre YouTube'));
  assert.deepEqual(await page.evaluate(()=>window.readerOpens),[]);
  const expected=[];
  for (const [prefix,target] of [
    ['kick','https://kick.com/popout/fixture/chat'],
    ['song','https://music.youtube.com/'],
    ['live','https://www.tiktok.com/@fixture/live']
  ]) {
    await page.waitForFunction(id=>!document.getElementById(id+'-connect').disabled,prefix);
    await page.evaluate(id=>{
      const button=document.getElementById(id+'-connect');
      button.click();
      button.click();
    },prefix);
    expected.push(target);
    await page.waitForFunction(n=>window.readerOpens.length===n,expected.length);
    assert.deepEqual(await page.evaluate(()=>window.readerOpens),expected);
  }
  console.log('OK · Apertura individual bajo demanda, sin duplicar ni navegar a sitios reales');
  await startReader('nuevo');
  await live.waitForTimeout(2500);
  await waiting();
  await reader.close();
  await startReader('reader','ajeno');
  await live.waitForTimeout(2500);
  await waiting();
  assert.match(await page.textContent('#kick-info'),/abre el chat/);
  await kick.goto('https://kick.com/popout/fixture/chat/');
  await live.goto('https://www.tiktok.com/@fixture/live');
  await receive('Navegador reiniciado');
  await stopStudio();
  await startStudio();
  await receive('Broadcast reiniciado');
  await reader.close();
  await stopStudio();
  await startReader();
  await startStudio();
  await receive('Ambos reiniciados');
  assert.deepEqual(await page.locator('#request-list li span').allTextContents(),
    ['Manual','Amanecer · Pidió Ana','Noche · Pidió Eva']);
  await page.evaluate(()=>document.querySelector('#live-unlink').click());
  await stopStudio();
  await startStudio();
  await live.reload();
  await live.waitForTimeout(3000);
  assert.ok(await page.isDisabled('#live-unlink'));
  assert.ok(await page.isDisabled('#live-connect'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('masterrec.tiktok.link')),null);
  await receiveOthers('Sin TikTok');
  await kick.goto('https://kick.com/popout/otro/chat');
  await page.waitForFunction(()=>document.querySelector('#kick-info').textContent.includes('Cambió el canal'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('masterrec.kick.link')),null);
  await page.evaluate(()=>document.querySelector('#song-auto').click());
  await page.reload();
  assert.ok(!await page.isChecked('#song-auto'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('masterrec.music.link')),null);
  console.log('OK · Revocación persistente, perfil y canal aislados');
} finally {
  await reader?.close();
  await stopStudio();
}
