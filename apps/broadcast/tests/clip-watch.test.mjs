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

test('Una reserva recuperada se entrega una vez y se cierra al cambiar el tamaño',async()=>{
  const slot=clipStandby(()=>{throw Error('No debe crear otro codificador');});
  const canvas={width:1920,height:1080};
  let closed=0, rearmed=0;
  const recorder={rearm:()=>++rearmed>0,close:()=>closed++};
  assert.equal(slot.offer(canvas,{rearm:()=>false}),false);
  assert.equal(slot.offer(canvas,recorder),true);
  assert.equal(slot.offer(canvas,recorder),false);
  assert.equal(rearmed,1);
  assert.equal((await slot.take(1920,1080)).recorder,recorder);
  assert.equal(slot.take(1920,1080),null);
  assert.equal(slot.offer(canvas,recorder),true);
  assert.equal(slot.take(1280,720),null);
  await new Promise(setImmediate);
  assert.equal(closed,1);
});
