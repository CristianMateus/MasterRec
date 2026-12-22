import test from 'node:test';
import assert from 'node:assert/strict';
import {newContent,contentAt,validateBook,createProgramContent} from '../web/episode-content.mjs';

test('Las capas se heredan a partir de su segmento y se pueden omitir una sola vez',()=>{
  const local=newContent('text');
  const shared={...newContent('ticker'),scope:'episode'};
  const book={steps:[{}, {content:[local,shared]}, {omit:[shared.id]}, {}]};
  const original=structuredClone(book);
  assert.deepEqual(contentAt(book,0),[]);
  assert.deepEqual(contentAt(book,1),[local,shared]);
  assert.deepEqual(contentAt(book,2),[]);
  assert.deepEqual(contentAt(book,3),[shared]);
  assert.deepEqual(book,original);
});

test('Verificar detecta archivos, escenas, capturas y capas ausentes',()=>{
  const book={steps:[{name:'Uno',content:[newContent('capture',[{key:'capture:a'}])],music:'song',
    overlays:{unknown:{mode:'show'}},multimedia:{file:{key:'absent'}}},{name:'Dos'}]};
  const issues=validateBook(book,(_,part)=>part.name==='Uno'?{}:null,()=>[{id:'file',name:'Lista',playlist:['absent']}],new Map(),()=>false);
  assert.equal(issues.length,5);
});

test('Un fallo conserva el programa y una salida retenida mantiene su propio cursor',async t=>{
  globalThis.OffscreenCanvas=class {getContext(){return {}; }};
  globalThis.HTMLVideoElement=class {};
  t.after(()=>{delete globalThis.OffscreenCanvas;delete globalThis.HTMLVideoElement;});
  const cleared=[],disposed=[];
  const media={
    async load(key){if (key==='missing') throw Error();return {key,dispose:()=>disposed.push(key)};},
    clear(layer){cleared.push(layer);},
    apply(layer,cue){layer.currentKey=cue.key;}
  };
  let scene={outputs:{vertical:{enabled:true}}};
  const layout={format:'vertical'};
  const program=createProgramContent({media,layouts:new Map([['vertical',layout]]),currentScene:()=>scene,clock:()=>0,volume(){}});
  const deck={...newContent('presentation',[{key:'a'},{key:'b'}]),scope:'episode'};
  const book={steps:[{content:[deck]}, {}, {content:[newContent('music',[{key:'ok'}]),newContent('music',[{key:'missing'}])]}]};
  (await program.prepare(book,0,scene,true)).commit();
  const [first]=program.active();
  await program.change(first,1);
  await assert.rejects(program.prepare(book,2,scene,false),/No se pudo abrir/);
  assert.deepEqual(disposed,['ok']);
  assert.equal(program.active()[0],first);
  const second={outputs:{vertical:{enabled:false}}};
  const next=await program.prepare(book,1,second,false);
  layout.program={content:program.active()};
  scene=second;
  next.commit();
  const [live]=program.active();
  assert.notEqual(live,first);
  assert.equal(live.index,1);
  await program.change(live,0);
  assert.equal(program.forLayout(layout)[0].currentKey,'b');
  assert.deepEqual(cleared,[]);
  layout.program=null;
  program.sweep();
  assert.deepEqual(cleared,[first]);
  program.clear();
  assert.deepEqual(cleared,[first,live]);
});
