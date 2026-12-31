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
  await page.route('**/studio.mjs',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text() + `
      window.musicFrame = format => {
        const layout = layouts.get(format);
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.canvas.width = layout.canvas.width;
        ctx.canvas.height = layout.canvas.height;
        const labels = [];
        ctx.fillText = value => labels.push(value);
        draw(layout,ctx,false);
        return labels;
      };`});
  });
  await page.goto(url);
  await page.waitForFunction(()=>!!document.querySelector('#kick-pair').onclick);
  await page.locator('#live-source').evaluate(el=>{ el.value='extension'; el.dispatchEvent(new Event('change')); });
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
    body:'<ytmusic-player-bar><div class="title">Metadato</div><button class="next-button">Next</button></ytmusic-player-bar><ytmusic-player><video></video></ytmusic-player>'}));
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
  await post(live,'/musica:my name is mud');
  await page.waitForFunction(()=>document.querySelector('#request-count').textContent==='2');
  const widgetState = () => page.evaluate(() => {
    const project = JSON.parse(localStorage.getItem('masterrec-broadcast-project'));
    return project.scenes.find(scene => scene.id === project.sceneId).layers
      .filter(source => source.kind === 'nowPlaying').map(({boxes}) => boxes);
  });
  assert.deepEqual(await widgetState(), []);
  await page.evaluate(() => {
    document.querySelector('#song-requests').open = true;
    document.querySelector('#request-widget').click();
  });
  await page.waitForFunction(() => document.querySelector('#request-widget').disabled);
  await page.evaluate(() => document.querySelector('#request-widget').click());
  await page.waitForFunction(() => {
    const project = JSON.parse(localStorage.getItem('masterrec-broadcast-project'));
    return project.scenes.find(scene => scene.id === project.sceneId).layers.some(layer => layer.kind === 'nowPlaying');
  });
  const [widget, duplicate] = await widgetState();
  assert.ok(widget.horizontal.included && widget.vertical.included && !duplicate);
  await music.evaluate(()=>{
    document.body.insertAdjacentHTML('beforeend','<ytmusic-player-queue><ytmusic-player-queue-item selected><span class="song-title"></span></ytmusic-player-queue-item><ytmusic-player-queue-item><span class="song-title">Siguiente</span></ytmusic-player-queue-item></ytmusic-player-queue>');
    document.querySelector('.song-title').textContent=document.querySelector('.title').textContent;
  });
  await page.waitForFunction(()=>document.querySelector('#request-upcoming li')?.textContent==='Siguiente');
  await post(kick,'/music:Noche');
  await page.waitForFunction(()=>document.querySelector('#request-chat-status').textContent.includes('3 en la cola'));
  assert.equal(await page.textContent('#request-upcoming'),'Siguiente');
  assert.deepEqual(await rows.allTextContents(),['Suena · Manual','my name is mud · Pidió Ana','Noche · Pidió Eva']);
  assert.equal(await page.inputValue('#request-title'),'Borrador');
  await toggle('request-undo');
  assert.deepEqual(await rows.allTextContents(),['Manual','my name is mud · Pidió Ana','Noche · Pidió Eva']);
  await toggle('request-chat');
  await post(kick,'/cancion:Pausada');
  await page.waitForFunction(()=>document.querySelector('#kick-recent').textContent.includes('Pausada'));
  await toggle('request-chat');
  await post(live,'-musica:cancion:"   "');
  await page.waitForFunction(()=>document.querySelector('#live-recent').textContent.includes('-musica:cancion:" "'));
  await post(live,'/musica:my name is mud');
  await post(kick,'/music:Noche');
  await page.waitForTimeout(650);
  assert.equal(await rows.count(),3);
  assert.equal(await page.textContent('#song-info'),'Primera autorización');
  console.log('OK · TikTok y Kick, cola vinculada, moderación, borrador y duplicados');
}
async function approveRequests() {
  await music.evaluate(()=>{
    document.body.insertAdjacentHTML('beforeend','<ytmusic-search-box-renderer><input></ytmusic-search-box-renderer><ytmusic-search-page></ytmusic-search-page>');
    const input = document.querySelector('ytmusic-search-box-renderer input');
    window.actions = [];
    input.onkeypress = event => {
      if (event.key !== 'Enter') return;
      history.replaceState({},'', '/search?q='+encodeURIComponent(input.value));
      window.actions.push(input.value);
      const results = document.querySelector('ytmusic-search-page');
      results.replaceChildren();
      for (const suffix of input.value === 'Noche' ? ['Única'] : ['Uno','Dos']) {
        const row = document.createElement('ytmusic-responsive-list-item-renderer');
        row.innerHTML = '<div class="title"><a href="/watch?v='+suffix+'">Tema '+suffix+'</a></div><div class="subtitle"><a>Artista</a></div><ytmusic-menu-renderer><button>Me gusta</button><button aria-label="Más opciones">Menú</button></ytmusic-menu-renderer>';
        results.append(row);
        row.querySelector('[aria-label="Más opciones"]').onclick = () => {
          const next = suffix === 'Única';
          const popup = document.createElement(next ? 'div' : 'ytmusic-menu-popup-renderer');
          popup.innerHTML = next
            ? '<button>Start mix</button><button><span>Play next</span></button><button>Add to queue</button><button>Save to playlist</button>'
            : '<ytmusic-menu-service-item-renderer>Reproducir a continuación</ytmusic-menu-service-item-renderer><yt-list-item-view-model aria-label="Agregar a la fila">Agregar a la fila ⌘</yt-list-item-view-model>';
          document.body.append(popup);
          if (next) {
            results.setAttribute('aria-hidden','true');
            popup.firstChild.focus();
          }
          const action = next ? popup.children[1] : popup.lastChild;
          action.onclick = () => {
            results.removeAttribute('aria-hidden');
            window.actions.push(suffix);
            const target = document.querySelector(next ? 'ytmusic-player-queue [selected]' : 'ytmusic-player-queue');
            target.insertAdjacentHTML(next ? 'afterend' : 'beforeend',
              '<ytmusic-player-queue-item><span class="song-title">Tema '+suffix+'</span><span class="byline">Artista</span></ytmusic-player-queue-item>');
            popup.remove();
          };
        };
      }
    };
  });
  const actions = () => music.evaluate(()=>window.actions);
  const approve = () => page.locator('#request-list .pending button[title="Aprobar"]').first().evaluate(el=>el.click());
  assert.equal(await page.locator('#request-list .pending').count(),2);
  assert.deepEqual(await actions(),[]);
  await approve();
  await page.waitForFunction(()=>document.querySelectorAll('#request-matches button').length===2);
  assert.deepEqual(await actions(),['my name is mud']);
  await page.locator('#request-matches button').last().evaluate(el=>el.click());
  await page.waitForFunction(()=>document.querySelectorAll('#request-list .pending').length===1);
  assert.deepEqual(await actions(),['my name is mud','Dos']);
  assert.equal(await page.textContent('#song-next'),'Sigue · Siguiente');
  await page.selectOption('#request-placement','next');
  await approve();
  await page.waitForFunction(()=>!document.querySelector('#request-list .pending'));
  assert.deepEqual(await actions(),['my name is mud','Dos','Noche','Única']);
  await page.waitForFunction(()=>document.querySelector('#song-next').textContent==='Sigue · Tema Única · Artista');
  assert.equal(await music.evaluate(()=>document.querySelector('video').paused),false);
  assert.equal(await music.textContent('ytmusic-player-queue [selected] + * .song-title'),'Tema Única');
  assert.equal(await music.textContent('ytmusic-player-queue [selected] .song-title'),'Primera autorización');
  const frame = format => page.evaluate(format=>window.musicFrame(format),format);
  await page.evaluate(()=>document.querySelector('#request-separate').click());
  for (const format of ['horizontal','vertical']) {
    const labels = await frame(format);
    assert.ok(labels.some(text=>text.startsWith('Sigue · Tema Única')),JSON.stringify(labels));
    assert.ok(labels.some(text=>text.startsWith('Petición · Tema Dos')),JSON.stringify(labels));
    assert.ok(!labels.includes('PETICIONES MUSICALES'));
  }
  const mode = value => page.locator('#song-layout').evaluate((el,value)=>{
    el.value=value; el.dispatchEvent(new Event('change'));
  },value);
  await mode('separate');
  assert.ok((await frame('horizontal')).includes('PETICIONES MUSICALES'));
  await mode('combined');
  await kick.evaluate(()=>document.querySelector('span').textContent='/music:Otra');
  await page.waitForFunction(()=>document.querySelector('#request-list .pending'));
  await approve();
  await page.waitForFunction(()=>document.querySelectorAll('#request-matches button').length===2);
  await page.locator('#request-matches button').last().evaluate(el=>el.click());
  await page.waitForFunction(()=>document.querySelector('#request-result').textContent.includes('ya figura'));
  assert.equal(await page.locator('#request-list .pending').count(),1);
  assert.deepEqual(await actions(),['my name is mud','Dos','Noche','Única','Otra']);
  await page.locator('#request-list .pending button[title="Rechazar"]').evaluate(el=>el.click());
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('masterrec-broadcast-project')).songRequests.filter(item=>item.confirmed).length===2 &&
    JSON.parse(localStorage.getItem('masterrec-broadcast-project')).songRequests.length===3);
  const togglePlayback = () => page.locator('#song-pause').evaluate(el=>el.click());
  const waitForButton = label=>page.waitForFunction(label=>{
    const button=document.querySelector('#song-pause');
    return !button.disabled && button.textContent===label;
  },label);
  await waitForButton('Pausar');
  await togglePlayback();
  await waitForButton('Reanudar');
  assert.equal(await music.evaluate(()=>document.querySelector('video').paused),true);
  await togglePlayback();
  await waitForButton('Pausar');
  assert.equal(await music.evaluate(()=>document.querySelector('video').paused),false);
  await music.evaluate(()=>document.querySelector('video').pause());
  await waitForButton('Reanudar');
  await togglePlayback();
  await waitForButton('Pausar');
  await music.evaluate(()=>{
    const bar = document.querySelector('ytmusic-player-bar');
    window.skips=0;
    bar.querySelector('.next-button').onclick = () => {
      window.skips++;
      const old = document.querySelector('ytmusic-player-queue [selected]');
      const next = old.nextElementSibling;
      bar.querySelector('.title').textContent=next.querySelector('.song-title').textContent;
      bar.insertAdjacentHTML('beforeend','<span class="byline"><a>Artista</a></span>');
      next.setAttribute('selected','');
      old.removeAttribute('selected');
    };
  });
  await page.locator('#song-skip').evaluate(button=>{button.click();button.click();});
  await page.waitForFunction(()=>document.querySelector('#song-next').textContent==='Sigue · Siguiente' &&
    document.querySelector('#request-count').textContent==='2' &&
    JSON.parse(localStorage.getItem('masterrec-broadcast-project')).songRequests.length===2);
  assert.equal(await music.evaluate(()=>window.skips),1);
  assert.equal(await page.isDisabled('#song-skip'),false);
  assert.doesNotMatch(await page.textContent('#request-list'),/Tema Única/);
  console.log('OK · pausa, reanudación, pausa externa y doble clic de salto');
  assert.ok((await frame('vertical')).includes('Pidió Eva'));
  console.log('OK · cola real, aprobación, cambio de siguiente y retirada al sonar');
  // No current player or queue. Only the selected result should start.
  await music.evaluate(()=>{
    document.querySelector('ytmusic-player-queue').remove();
    document.querySelector('ytmusic-player').remove();
    document.querySelector('ytmusic-player-bar').replaceChildren();
    const input = document.querySelector('ytmusic-search-box-renderer input');
    window.starts = [];
    input.addEventListener('keypress',()=>{
      for (const row of document.querySelectorAll('ytmusic-responsive-list-item-renderer')) {
        const button = document.createElement('button');
        button.textContent = 'Play';
        row.append(button);
        button.onclick = async () => {
          const title = row.querySelector('.title').textContent;
          window.starts.push(title);
          const player = document.createElement('ytmusic-player');
          const video = document.createElement('video');
          player.append(video);
          document.body.append(player);
          const bar = document.querySelector('ytmusic-player-bar');
          bar.innerHTML = '<span class="title"></span><span class="byline"><a>Artista</a></span>';
          bar.querySelector('.title').textContent = title;
          const canvas = document.createElement('canvas');
          video.muted = true;
          video.srcObject = canvas.captureStream(5);
          const timer = setInterval(()=>canvas.getContext('2d').fillRect(0,0,4,4),200);
          try { await video.play(); } finally { clearInterval(timer); }
        };
      }
    });
  });
  await page.waitForFunction(()=>document.querySelector('#song-info').textContent.includes('sin canción'));
  await kick.evaluate(()=>document.querySelector('span').textContent='/music:Inicio');
  await page.waitForFunction(()=>document.querySelector('#request-list .pending'));
  await approve();
  await page.waitForFunction(()=>document.querySelectorAll('#request-matches button').length===2);
  assert.deepEqual(await music.evaluate(()=>window.starts),[]);
  await page.locator('#request-matches button').first().evaluate(el=>el.click());
  await page.waitForFunction(()=>document.querySelector('#song-info').textContent==='Tema Uno · Artista' &&
    !document.querySelector('#request-list .pending') && document.querySelector('#request-count').textContent==='2');
  assert.deepEqual(await music.evaluate(()=>window.starts),['Tema Uno']);
  assert.ok((await frame('vertical')).includes('Pidió Eva'));
  console.log('OK · primera petición con reproductor vacío');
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
  await approveRequests();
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
    ['Manual','Tema Dos · Artista  ·  Pidió Ana']);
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
