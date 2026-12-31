import test from 'node:test';
import assert from 'node:assert/strict';
import { samples } from '../stream-diagnostics.mjs';
import {cadence,describe,inputGaps} from '../web/cadence.mjs';
import { advice } from '../web/diagnostics.mjs';
import { deviceFrames } from '../web/device-frames.mjs';

test('detect repeated pictures and a timestamp gap independently',()=>{
  const s=samples();
  for (const [t,key] of [[0,'a'],[33,'a'],[66,'a'],[100,'b'],[301,'c']]) s.frame(t,key);
  const r=s.finish();
  assert.equal(r.repeated,2);
  assert.equal(r.maxGap,201);
  assert.equal(r.gapAt,.1);
  assert.equal(r.laterGap,0);
  assert.equal(r.holds,2);
  assert.throws(()=>samples().finish());
});
test('30 fps gameplay sampled at 60 Hz is not a stall',()=>{
  const s=samples();
  for(let i=0;i<=120;i++) s.frame(i*1000/60,String(i>>1));
  const window=s.finish();
  assert.equal(window.holds,0);
  const r={frames:[30],input:[30],paint:[30],max:36,h:[30],v:[],gpu:[],enc:[],window};
  assert.match(advice(r),/estable/);
  assert.match(advice({...r,input:[19]}),/capturadora/);
  assert.match(advice({...r,frames:[26]}),/composición/);
  assert.match(advice({...r,v:[24]}),/grabación/);
  assert.match(advice({...r,gpu:[96]}),/GPU/);
});
test('a camera burst is shared across both renders and released when closing',async t=>{
  const closed=[];
  let controller;
  const stream=new ReadableStream({start(c){controller=c;}});
  const previous=globalThis.MediaStreamTrackProcessor;
  globalThis.MediaStreamTrackProcessor=class {readable=stream;};
  t.after(()=>{globalThis.MediaStreamTrackProcessor=previous;});
  const input={readyState:'live',clone:()=>({stop:()=>closed.push('stop')})};
  const media={videoWidth:100,videoHeight:50,srcObject:{getVideoTracks:()=>[input]}};
  const frames=deviceFrames();
  const stages=[];
  frames.observe((track,stage)=>stages.push(stage));
  frames.advance(true);
  assert.equal(frames.get(media),media);
  for(const n of [1,2,3]) controller.enqueue({n,timestamp:n===3?300000:n*33000,displayWidth:100,displayHeight:50,close:()=>closed.push(n)});
  await new Promise(done=>setImmediate(done));
  frames.advance(true);
  assert.equal(frames.takeGaps().sourceMs,234);
  assert.equal(frames.takeGaps(),undefined);
  assert.equal(frames.get(media).n,2);
  assert.equal(frames.get(media).n,2);
  frames.advance(true);
  assert.equal(frames.get(media).n,3);
  frames.advance(false);
  assert.deepEqual(closed,[1,2,'stop',3]);
  assert.deepEqual(stages,['begin','delivery','delivery','delivery','used','used','end']);
  assert.equal(frames.get(media),media);
});


test('static content requires independent evidence of expected motion',()=>{
  const meter=cadence();
  for(let i=0;i<=60;i++) meter.frame(i*1000/30,'static');
  const s=meter.finish();
  assert.equal(s.fps,30);
  assert.equal(s.effective,0);
  assert.equal(s.gaps,0);
  assert.equal(s.repeated,60);
  assert.deepEqual(s.events,[{kind:'still',at:0,ms:2000}]);
  assert.match(describe('test',s),/indeterminadas/);
  assert.match(describe('test',s,true),/posibles congelaciones/);
});

test('a freeze with fresh deliveries differs from a missing delivery',()=>{
  const meter=cadence(0);
  for(let i=0;i<90;i++) {
    if(i>=61 && i<75) continue;
    meter.frame(i*1000/30,i>15 && i<30?15:i);
  }
  const s=meter.finish(3000);
  assert.equal(s.p95,33);
  assert.equal(s.gaps,1);
  assert.equal(s.stills,1);
  assert.deepEqual(s.events,[{kind:'still',at:500,ms:500},{kind:'gap',at:2000,ms:500}]);
  assert.equal(s.maxGap,500);
});

test('end of observation includes a stopped track and never synthesizes frames',()=>{
  const meter=cadence(0);
  meter.frame(33);
  meter.frame(66);
  const s=meter.finish(1000);
  assert.equal(s.fps,2);
  assert.equal(s.gaps,1);
  assert.equal(s.stills,0);
  assert.deepEqual(s.events,[{kind:'gap',at:66,ms:934}]);
  assert.equal(cadence(10).finish(1010).maxGap,1000);
});

test('late frames, delivery gaps and visual stalls stay separate with bounded detail',()=>{
  const meter=cadence();
  meter.frame(0,'a');
  meter.frame(67,'b');
  for(let i=1;i<=40;i++) meter.frame(67+150*i,'b');
  const s=meter.finish();
  assert.equal(s.late,1);
  assert.equal(s.stills,0);
  assert.equal(s.gaps,40);
  assert.equal(s.events.length,24);
  assert.match(describe('test',s),/limitado/);
});

test('compare late reads and source gaps without assuming a shared clock',()=>{
  const trace=inputGaps(1000);
  trace.frame(1010,7000000);
  trace.frame(1210,7033333);
  trace.frame(1243,7233333);
  trace.frame(1443,7433333);
  assert.deepEqual(trace.events,[
    {at:10,delivery:200,source:33},
    {at:210,delivery:33,source:200},
    {at:243,delivery:200,source:200}
  ]);
});
