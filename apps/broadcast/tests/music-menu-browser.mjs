import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({channel:'msedge', headless:true});
try {
  const page = await browser.newPage();
  await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:`
    <ytmusic-search-page><ytmusic-card-shelf-renderer>
      <div class="title"><a href="/watch?v=test">Prueba</a></div>
      <ytmusic-menu-renderer><button aria-label="More options">...</button></ytmusic-menu-renderer>
    </ytmusic-card-shelf-renderer></ytmusic-search-page>
    <ytmusic-player-queue>
      <ytmusic-player-queue-item selected><span class="song-title">Actual</span></ytmusic-player-queue-item>
      <ytmusic-player-queue-item><span class="song-title">Otra</span></ytmusic-player-queue-item>
    </ytmusic-player-queue>`}));
  await page.goto('https://music.youtube.com/search?q=Prueba');
  for (const scenario of ['portal','shadow','wrongPosition','missing','ambiguous','ignored','paused','blocked','ended']) {
    await page.reload();
    await page.evaluate(scenario=>{
      window.chrome.runtime={id:'fixture',onMessage:{addListener(fn){window.receiveJob=fn;}}};
      window.actions=[];
      if (['paused','blocked','ended'].includes(scenario)) {
        document.body.insertAdjacentHTML('beforeend','<ytmusic-player-bar><span class="title">Actual</span></ytmusic-player-bar><ytmusic-player><video></video></ytmusic-player>');
        const video=document.querySelector('video');
        const play=document.createElement('button');
        play.textContent='Reproducir';
        play.onclick=()=>actions.push('Reproducir');
        document.querySelector('ytmusic-card-shelf-renderer').append(play);
        if (scenario === 'blocked') {
          document.querySelector('ytmusic-player-queue').remove();
          document.querySelector('ytmusic-player-bar').remove();
        } else if (scenario === 'ended') {
          document.querySelector('ytmusic-player-queue-item:last-child').remove();
          Object.defineProperty(video,'ended',{value:true});
        }
      }
      document.querySelector('button').onclick=()=>{
        const popup=document.createElement(scenario === 'wrongPosition' ? 'ytmusic-popup-container' : 'div');
        document.body.append(popup);
        const root=scenario === 'portal' ? popup : popup.attachShadow({mode:'open'});
        document.querySelector('ytmusic-search-page').setAttribute('aria-hidden','true');
        for (const title of ['Start mix','Play next','Add to queue','Save to playlist']) {
          if (scenario === 'missing' && title === 'Play next') continue;
          const item=document.createElement('div');
          const label=document.createElement('span');
          label.textContent=title;
          item.append(label);
          root.append(item);
          if (scenario === 'ambiguous' && title === 'Play next') root.append(item.cloneNode(true));
          label.onclick=()=>{
            actions.push(title);
            if (scenario === 'ignored') return;
            const queue=document.querySelector('ytmusic-player-queue');
            const wrong=scenario === 'wrongPosition';
            const target=wrong ? queue : queue.querySelector('[selected]');
            target.insertAdjacentHTML(wrong ? 'beforeend' : 'afterend','<ytmusic-player-queue-item><span class="song-title">Prueba</span></ytmusic-player-queue-item>');
            popup.remove();
          };
        }
      };
    },scenario);
    await page.addScriptTag({path:fileURLToPath(new URL('../tab-extension/music-requests.js',import.meta.url))});
    const result=await page.evaluate(async()=>{
      const send=control=>new Promise(resolve=>receiveJob({musicJob:{...control,expires:Date.now()+3000}},{id:'fixture'},resolve));
      const {matches}=await send({query:'Prueba'});
      await new Promise(resolve=>setTimeout(resolve,0));
      const reply=await send({choice:matches[0].choice,next:true});
      return {reply,actions};
    });
    if (scenario === 'blocked' || scenario === 'ended')
      assert.deepEqual(result,{reply:{error:'startUnconfirmed'},actions:['Reproducir']});
    else if (scenario === 'missing') assert.deepEqual(result,{reply:{error:'isolated'},actions:[]});
    else if (scenario === 'ambiguous') assert.deepEqual(result,{reply:{error:'ambiguous'},actions:[]});
    else if (scenario === 'ignored') assert.deepEqual(result,{reply:{error:'clickIgnored'},actions:['Play next']});
    else assert.deepEqual(result,{reply:scenario === 'wrongPosition' ? {error:'position'} : {added:true},actions:['Play next']});
    console.log('OK',scenario,result);
  }
} finally { await browser.close(); }
