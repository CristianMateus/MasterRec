import {test} from 'node:test';
import assert from 'node:assert/strict';
import {introClock} from '../web/potaje-news.mjs';
import {createIntros,introOptions} from '../web/intro-playback.mjs';

test('Las escenas anteriores empiezan sin pista, reloj, silencio ni intro automática en live',()=>{
  assert.deepEqual(introOptions(),{seconds:0,mute:false,level:25,track:'',live:false});
  assert.equal(introClock(119.01),'02:00');
  assert.equal(introClock(-.2),'00:00');
});

test('El silencio de intro se aplica por salida sin cambiar el estado guardado',t=>{
  const elements=new Map();
  globalThis.document={getElementById(id){
    if (!elements.has(id)) elements.set(id,{getAttribute(){},setAttribute(){}});
    return elements.get(id);
  }};
  t.after(()=>{delete globalThis.document;});
  const layouts=new Map(['horizontal','vertical'].map(format=>[format,{format}]));
  const horizontal=layouts.get('horizontal'),vertical=layouts.get('vertical');
  const scene={outputs:{horizontal:{enabled:true},vertical:{enabled:true}},introOptions:{mute:true,seconds:15}};
  const intro=createIntros({layouts,scene:()=>scene,volume(){}});
  const session={};
  intro.begin(scene,'Prueba',session,vertical);
  assert.ok(intro.muted(vertical));
  assert.ok(!intro.muted(horizontal));
  intro.tick(session.intro.end-1);
  assert.ok(intro.muted(vertical));
  intro.tick(session.intro.end);
  assert.ok(!intro.muted(vertical));
  assert.equal(session.intro,null);
  horizontal.program={};
  intro.take('Privada');
  assert.ok(!intro.muted(horizontal));
  assert.ok(intro.muted(vertical));
  intro.stopAll();
  assert.ok(!intro.muted(vertical));
  assert.equal(scene.introOptions.mute,true);
  scene.introOptions.mute=false;
  intro.take('Sin silencio');
  assert.ok(!intro.muted(vertical));
  intro.stopAll();
});
