import test from 'node:test';
import assert from 'node:assert/strict';
import { clipStandby, intervalSummary, clipWatch } from '../web/clip-watch.mjs';

test('El codificador pertenece a una sola salida y se invalida al cambiar resolución',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let closed=0;
  const slot=clipStandby(async(width,height)=>({width,height,recorder:{close(){closed++;}}}));
  slot.schedule(720,1280);
  t.mock.timers.tick(350);
  await new Promise(setImmediate);
  assert.equal(slot.ready,true);
  slot.schedule(1080,1920);
  await new Promise(setImmediate);
  assert.equal(closed,1);
  t.mock.timers.tick(350);
  await new Promise(setImmediate);
  const pending=slot.take(1080,1920);
  assert.equal(slot.take(1080,1920),null);
  assert.equal((await pending).ready,true);
  slot.clear();
  assert.equal(closed,1);
});

test('Cerrar el proyector libera también el codificador pendiente',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let closed=false;
  const slot=clipStandby(async()=>({recorder:{close(){closed=true;}}}));
  slot.schedule(1080,1920);
  t.mock.timers.tick(350);
  slot.clear();
  await new Promise(setImmediate);
  assert.equal(closed,true);
});

test('La pausa que cruza el clic queda asignada al intervalo posterior',()=>{
  const data=intervalSummary([940,973,1080,1113,4000],1000,4000);
  assert.deepEqual(data,{frames:2,gap:107,pauses:1,fps:2/3});
});

test('Los informes distinguen preparación, inicio y parada',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const events=[], results=[];
  const watch=clipWatch(x=>events.push(x.event),x=>results.push(x));
  watch.frame(performance.now());
  watch.mark()(true,true);
  t.mock.timers.tick(3050);
  watch.mark(true);
  t.mock.timers.tick(3050);
  assert.deepEqual(events,['clip_before','clip_ready','clip_after','clip_stop']);
  assert.equal(results[0].ready,true);
  assert.equal(results[1].stopping,true);
});
