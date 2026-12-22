import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const folder=await mkdtemp(join(tmpdir(),'masterrec-scenes-'));
const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),windowsHide:true,
  env:{...process.env,MASTERREC_BROADCAST_PORT:'24943',MASTERREC_LOGS:folder,MASTERREC_RECORDINGS:folder}});
let browser;
try {
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server');})]);
  browser=await chromium.launch({channel:'msedge',headless:true});
  const p=await browser.newPage({permissions:[],viewport:{width:1366,height:768}});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message); console.error(e.message);});
  p.setDefaultTimeout(9000);
  await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:24943/')?r.continue():r.abort());
  await p.addInitScript(()=>{
    if (sessionStorage.seeded) return;
    sessionStorage.seeded='1';
    const box={x:0,y:90,w:100,h:8,visible:true,included:true,order:1,crop:{left:0,right:0,top:0,bottom:0}};
    const output={enabled:true,mode:'off',quality:'720'};
    const layer={id:'shared',kind:'ticker',name:'Texto',text:'Contenido',boxes:{horizontal:box,vertical:box}};
    localStorage.setItem('masterrec-broadcast-project',JSON.stringify({
      sceneId:'s0',savedAt:1,microphoneEnabled:false,
      scenes:['Inicio','Vídeo A','Vídeo B','Final'].map((name,i)=>({id:'s'+i,name,outputs:{horizontal:output,vertical:output},layers:[layer]})),
      episodes:[{id:'e',title:'Noticias',target:10,steps:[{id:'old',name:'Anterior',scene:'s1',time:120,script:'Privado',warning:5,priority:'Normal'}]}]
    }));
  });
  await p.goto('http://127.0.0.1:24943/');
  const open=async()=>{await p.waitForSelector('#scenes option',{state:'attached'});await p.click('#delete-scene');};
  const count=async n=>p.waitForFunction(n=>document.querySelector('#scenes').options.length===n,n);
  const remove=async(accept=true)=>{
    await p.click('#sm-delete');
    await p.click(accept?'.studio-question [data-accept]':'.studio-question [data-cancel]');
    if (accept) await p.waitForSelector('#scene-manager',{state:'hidden'});
  };
  await open();
  await p.fill('#sm-search','video');
  await p.click('#sm-all');
  assert.equal(await p.locator('#sm-list input:checked').count(),2);
  assert.match(await p.textContent('#sm-list'),/1 segmento/);
  await remove(false);
  await count(4);
  await remove();
  await count(2);
  await p.reload();
  await open();
  await count(2);
  await p.click('#sm-trash');
  await p.click('#sm-all');
  await p.click('#sm-restore');
  await count(4);
  assert.equal(await p.inputValue('#ep-scene'),'s1');
  await open();
  await p.check('#sm-list input[value=s0]');
  await remove();
  await count(3);
  assert.equal(await p.inputValue('#scenes'),'s3');
  await open();
  await p.click('#sm-all');
  assert.equal(await p.locator('#sm-list input:checked').count(),2);
  await p.check('#sm-list input[value=s3]');
  assert.ok(await p.isDisabled('#sm-delete'));
  await p.uncheck('#sm-list input[value=s3]');
  await remove();
  await count(1);
  await open();
  assert.ok(await p.isDisabled('#sm-list input'));
  await p.click('#sm-trash');
  await p.check('#sm-list input[value=s0]');
  await remove();
  const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('masterrec-broadcast-project')));
  assert.deepEqual(data.sceneTrash.map(s=>s.id),['s1','s2']);
  assert.equal(data.scenes[0].layers[0].text,'Contenido');
  assert.equal(data.episodes[0].steps[0].scene,'s1');
  assert.deepEqual(errors,[]);
  console.log('OK · eliminación individual, lote, cancelación, restauración y última escena');
} finally {await browser?.close();server.kill();}
