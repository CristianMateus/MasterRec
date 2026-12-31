import { useLegacyTikTok } from './legacy-tiktok.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'masterrec-chat-'));
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('../', import.meta.url), windowsHide: true, stdio: ['ignore','pipe','inherit'],
  env: { ...process.env, MASTERREC_BROADCAST_PORT: '24891', MASTERREC_LOGS: folder, MASTERREC_RECORDINGS: folder }
});
let browser;
try {
  const [message] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')]);
  assert.match(String(message), /127\.0\.0\.1:24891/);
  browser = await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  const p = await browser.newPage({permissions:[]});
  p.setDefaultTimeout(12000);
  const errors = [], voice = [];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{
    if (r.url().endsWith('/api/tts') && r.request().method()==='POST')
      voice.push([r.request().postDataJSON().text,r.status(),r.request().postDataJSON().style]);
  });
  let n=0, start=Infinity;
  await p.route('**/api/tab-focus', route => {
    const {action} = route.request().postDataJSON();
    const event = {name:'Test '+n,message:n%3===0?(Date.now()-start<12000?'Hola':'Gracias'):'Mensaje '+n};
    n++;
    return route.fulfill({json:action==='pair'?{id:'test',code:'test'}:{ready:true,ok:true,events:[event,event]}});
  });
  await useLegacyTikTok(p);
  await p.goto('http://127.0.0.1:24891');
  const samples = await p.evaluate(async () => {
    const {paintRows} = await import('/chat-widget.mjs');
    return [[640,360], [320,570]].map(([width,height]) => {
      const ctx = new OffscreenCanvas(width,height).getContext('2d');
      const messages = ['Hola 👋', 'Este mensaje largo ocupa varias líneas sin perder palabras ni emojis 👩‍🚀', 'Uno\nDos'];
      const rows = [], text = [];
      const rect = ctx.roundRect.bind(ctx);
      ctx.roundRect = (x,y,w,h,r) => {
        if (x === 0) rows.push({y,h});
        rect(x,y,w,h,r);
      };
      const fill = ctx.fillText.bind(ctx);
      ctx.fillText = (value,x,y) => {
        text.push({value, y, font:ctx.font});
        fill(value,x,y);
      };
      paintRows(ctx,width,height,messages.map((message,i) => ({type:'kick',name:'Autor '+i,message})));
      return {width, rows, text, messages};
    });
  });
  for (const {width, rows, text, messages} of samples) {
    const size = Math.round(width / 22);
    assert.equal(rows.length, 3);
    assert.ok(rows[2].h < Math.ceil(size * 2.42));
    assert.ok(rows[0].y - rows[1].y - rows[1].h < Math.ceil(size * .24));
    for (const [i,{y,h}] of rows.entries()) {
      const [author,...lines] = text.filter(t => t.y > y && t.y < y+h);
      assert.equal(author.value, 'Autor ' + (2-i));
      assert.ok(lines.every(t => t.font.includes(size + 'px')));
      assert.equal(lines.map(t => t.value).join(' '), messages[2-i].replace('\n',' '));
    }
    console.log('Chat', width, 'px, alturas', rows.map(row=>row.h));
  }
  await p.click('#live-monitor summary');
  await p.click('#live-pair');
  await p.waitForFunction(()=>document.querySelector('#live-info').textContent.includes('Pestaña conectada'));
  await p.click('#open-sources');
  await p.click('[data-add=chat]');
  await p.check('#chat-compact');
  await p.selectOption('[data-format=vertical] [data-field=quality]', '1080');
  const opened=p.waitForEvent('popup');
  await p.click('.vertical-window:visible');
  const popup=await opened;
  await popup.waitForFunction(()=>document.querySelector('canvas')?.height===1920);
  await p.evaluate(()=>{
    document.querySelector('#tts').open=true;
  });
  assert.equal(await p.inputValue('#quick-voice'),'off');
  if (process.argv.includes('--voice')) {
    await p.waitForFunction(()=>!document.querySelector('#quick-voice').disabled);
    assert.equal(await p.inputValue('#tts-voice'),'classic');
    start=Date.now();
    await p.selectOption('#quick-voice','fixed');
  }
  await p.waitForTimeout(40000);
  const status=await p.textContent('[data-format=vertical] .window-size');
  console.log(status, {polls:n, voice});
  assert.match(status,/Pausas/);
  assert.equal(await p.locator('#tts-messages li').count(),30);
  assert.equal(await p.locator('#live-recent li').count(),20);
  assert.equal(await p.locator('#live-recent').evaluate(el=>new Set([...el.children].map(child=>child.textContent)).size),20);
  assert.ok(await p.locator('#tts-messages').evaluate(el=>el.scrollHeight>el.clientHeight));
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('Mensaje ')),false);
  assert.deepEqual(errors,[]);
  if (process.argv.includes('--voice')) {
    assert.deepEqual(voice,[['Hola',200,'classic'],['Gracias',200,'classic']]);
    assert.ok(!await p.isDisabled('#quick-voice'));
    await p.selectOption('#quick-voice','off');
    for (const [style,text] of [['ald','Me gusta ir a Santa Marta'],['classic','Host prueba'],['clara','Sí']]) {
      await p.selectOption('#tts-voice',style);
      await p.fill('#tts textarea',text);
      const reply = p.waitForResponse(r=>r.url().endsWith('/api/tts') && r.request().method()==='POST',{timeout:35000});
      await p.click('#tts button[value=private]');
      assert.equal((await reply).status(),200);
      assert.deepEqual(voice.at(-1),[text,200,style]);
    }
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('masterrec-broadcast-project')).tts.style==='clara');
    assert.deepEqual(errors,[]);
    // No external connection. Verify that the alternate relay reaches the same voice.
    await p.evaluate(()=>document.querySelector('#live-unlink').click());
    await p.route('**/api/chat/protect',route=>route.fulfill({json:{value:'test'}}));
    await p.evaluate(()=>{
      window.WebSocket=class extends EventTarget {
        constructor() {
          super();
          window.testSocket=this;
          queueMicrotask(()=>this.dispatchEvent(new Event('open')));
        }
        close() {}
      };
      document.querySelector('#chat-session').value='localtest';
      document.querySelector('#chat-form').requestSubmit();
    });
    await p.waitForFunction(()=>window.testSocket);
    await p.selectOption('#quick-voice','all');
    const beforeRequests = voice.length;
    await p.evaluate(() => {
      for (const [type,chatmessage] of [['tiktok','/musica:Mud'],['kick','/music:Phill collins'],['tiktok','/cancion:Till the bell tows']]) {
        for (let i=0; i<2; i++) window.testSocket.dispatchEvent(new MessageEvent('message',{
          data:JSON.stringify({type,chatname:'Luna',chatmessage,textonly:true,id:chatmessage})
        }));
      }
    });
    await p.waitForFunction(()=>document.querySelector('#request-count').textContent==='3');
    assert.deepEqual(await p.locator('#request-list li span').allTextContents(),
      ['Mud','Phill collins','Till the bell tows'].map(title=>title+' · Pidió Luna'));
    assert.equal(await p.locator('#request-list .playing').count(),0);
    const response=p.waitForResponse(r=>r.url().endsWith('/api/tts') && r.request().method()==='POST' &&
      r.request().postDataJSON().text==='Hola desde el chat',{timeout:35000});
    await p.evaluate(()=>window.testSocket.dispatchEvent(new MessageEvent('message',{
      data:JSON.stringify({type:'tiktok',chatname:'Prueba',chatmessage:'Hola desde el chat 👋',textonly:true})
    })));
    assert.equal((await response).status(),200);
    assert.deepEqual(voice.slice(beforeRequests).map(([text])=>text),['Hola desde el chat']);
    assert.deepEqual(errors,[]);
  } else {
    assert.equal(voice.length,0);
    const pop=await browser.newPage();
    await pop.route('https://kick.com/**',route=>route.fulfill({contentType:'text/html',
      body:'<div id="chatroom-messages"><div data-index="0"><button title="Antes">Antes</button><span class="chat-entry-content">2</span></div></div>'}));
    await pop.goto('https://kick.com/popout/ensayo/chat');
    await pop.evaluate(()=>{
      window.chrome.runtime={id:'test',onMessage:{addListener(fn){window.reader=fn;}}};
    });
    await pop.addScriptTag({path:fileURLToPath(new URL('../tab-extension/kick.js',import.meta.url))});
    const read=()=>pop.evaluate(()=>{let result; reader({readKick:'test'},{id:'test'},data=>result=data);return result.events;});
    assert.deepEqual(await read(),[]);
    await p.route('**/api/tab-focus',async(route)=>{
      const {action,kick}=route.request().postDataJSON();
      if (!kick) return route.fallback();
      return route.fulfill({json:action==='pair'?{id:'kick',code:'abc'}:
        {ready:true,ok:true,events:action==='kick-chat'?await read():[]}});
    });
    await p.evaluate(()=>{
      document.querySelector('#poll-question').value='Juego';
      document.querySelector('#poll-options').value='Uno\nDos';
      document.querySelector('#poll-toggle').click();
      document.querySelector('#tools-kick').click();
      document.querySelector('#kick-pair').click();
    });
    await p.waitForFunction(()=>document.querySelector('#kick-info').textContent.includes('Pestaña conectada'));
    await pop.evaluate(()=>{
      document.querySelector('.chat-entry-content').textContent='1';
      document.querySelector('#chatroom-messages').insertAdjacentHTML('beforeend',
        '<div data-chat-entry><button class="inline font-bold">Antes</button><span class="font-normal">!voto 2</span></div>'+
        '<div data-index="2"><button title="Otra">Otra</button><span class="break-all">Mensaje de Kick</span></div>');
    });
    await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Mensaje de Kick'));
    assert.match(await p.textContent('#poll-status'),/1 voto/);
    assert.equal(await p.locator('#kick-recent li').count(),3);
    assert.match(await p.textContent('#live-info'),/Pestaña conectada/);
    await p.evaluate(()=>document.querySelector('#kick-unlink').click());
    await p.route('**/api/chat/protect',route=>route.fulfill({json:{value:'test'}}));
    await p.evaluate(()=>{
      window.WebSocket=class extends EventTarget {
        constructor(url) {
          super();
          window.relay=this;
          this.url=url;
          queueMicrotask(()=>this.dispatchEvent(new Event('open')));
        }
        close() {}
      };
      document.querySelector('#chat-session').value='https://socialstream.ninja/dock.html?session=localtest&server2';
      document.querySelector('#chat-form').requestSubmit();
    });
    await p.waitForFunction(()=>window.relay);
    assert.equal(await p.evaluate(()=>window.relay.url),'wss://io.socialstream.ninja/join/localtest/4');
    const status=()=>p.textContent('#chat-status');
    const deliver=data=>p.evaluate(data=>window.relay.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)})),data);
    assert.match(await status(),/sin datos/);
    await deliver({action:'ping'});
    assert.match(await status(),/Llegan datos/);
    await deliver({type:'youtube',chatname:'Test',chatmessage:'Otro canal'});
    assert.match(await status(),/otras fuentes/);
    const kick={type:'kickapi',chatname:'Demo',chatmessage:'Prueba de Kick'};
    await deliver({action:'content',value:JSON.stringify({overlayNinja:JSON.stringify(kick)})});
    assert.match(await status(),/se recibieron mensajes de Kick/);
    await p.waitForFunction(()=>document.querySelector('#tts-messages').textContent.includes('Prueba de Kick'));
    assert.deepEqual(errors,[]);
  }
} finally {
  await browser?.close();
  server.kill();
}
