import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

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
  await p.goto('http://127.0.0.1:24891');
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
    document.querySelector('#audio-setup').open=true;
    document.querySelector('#tts').open=true;
  });
  assert.equal(await p.isChecked('#tts-auto'),false);
  if (process.argv.includes('--voice')) {
    await p.waitForFunction(()=>!document.querySelector('#tts-auto').disabled);
    assert.equal(await p.inputValue('#tts-voice'),'classic');
    start=Date.now();
    await p.evaluate(()=>document.querySelector('#tts-auto').click());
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
    assert.ok(!await p.isDisabled('#tts-auto'));
    await p.evaluate(()=>document.querySelector('#tts-auto').click());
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
    const response=p.waitForResponse(r=>r.url().endsWith('/api/tts') && r.request().method()==='POST' &&
      r.request().postDataJSON().text==='Hola desde el chat',{timeout:35000});
    await p.evaluate(()=>window.testSocket.dispatchEvent(new MessageEvent('message',{
      data:JSON.stringify({type:'tiktok',chatname:'Prueba',chatmessage:'Hola desde el chat 👋',textonly:true})
    })));
    assert.equal((await response).status(),200);
    assert.deepEqual(errors,[]);
  } else assert.equal(voice.length,0);
} finally {
  await browser?.close();
  server.kill();
}
