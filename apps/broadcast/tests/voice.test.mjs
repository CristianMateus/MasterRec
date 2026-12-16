import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceEngine, MixLimiter } from '../web/voice-processor.mjs';

const rate = 48000;
const signal = (n, amplitude) => Float32Array.from({ length:n }, (_, i) => amplitude * Math.sin(i * 2 * Math.PI * 173 / rate));
function run(engine, input) {
  const out = new Float32Array(input.length);
  engine.process(input, out);
  assert.ok(out.every(Number.isFinite));
  return out;
}

test('automatic attenuation catches loud speech, releases and leaves normal levels alone', () => {
  const engine = new VoiceEngine(rate);
  const quiet = signal(4800, .15);
  assert.ok(Math.abs(Math.max(...run(engine, quiet).slice(2000)) - .15) < .005);
  const loud = run(engine, signal(rate, .99));
  assert.ok(loud.every(value => Math.abs(value) <= .71));
  assert.ok(engine.gain < .56);
  run(engine, new Float32Array(rate * 4));
  assert.ok(engine.gain > .99);
  engine.configure({ auto:false });
  assert.ok(Math.max(...run(engine, signal(4800, .99))) > .95);
});

test('detects abrupt digital cutouts and repeated buffers on the dry input', () => {
  const engine = new VoiceEngine(rate);
  run(engine, signal(9600,.3));
  run(engine, new Float32Array(1920));
  run(engine, signal(4800,.3));
  assert.equal(engine.fault,'gap');
  engine.fault = '';
  const block = signal(480,.3);
  for (let i=0; i<7; i++) run(engine,block);
  assert.equal(engine.fault,'repeat');
  for (const ms of [20,30,40]) {
    const check = new VoiceEngine(rate);
    const packet = signal(48 * ms,.22);
    for (let i = 0; i < 5; i++) run(check, packet);
    assert.equal(check.fault,'repeat');
  }
  engine.fault = '';
  run(engine, new Float32Array(rate));
  run(engine, signal(rate,.3));
  assert.equal(engine.fault,'');
});

test('pitch effects change the rate of zero crossings without changing duration', () => {
  for (const effect of ['helium','deep','robot']) {
    const engine = new VoiceEngine(rate);
    engine.configure({ auto:true, effect });
    const out = run(engine,signal(rate,.25));
    const crossings = out.reduce((n,v,i) => n + Number(v > 0 && out[i-1] <= 0),0);
    if (effect === 'helium') assert.ok(crossings > 220);
    if (effect === 'deep') assert.ok(crossings < 150 && crossings > 95);
    assert.equal(engine.fault,'');
    engine.configure({ auto:true, effect:'natural' });
    const input = signal(4800,.18);
    const reference = new VoiceEngine(rate);
    run(reference,signal(rate,.25));
    const natural = run(reference,input);
    assert.deepEqual(run(engine,input).slice(3000),natural.slice(3000));
  }
});

test('leveling lifts sustained low input, ignores room noise and filters rumble', () => {
  const engine = new VoiceEngine(rate);
  const low = run(engine,signal(rate * 2,.045));
  const peak = Math.max(...low.slice(-4800));
  assert.ok(peak > .075 && peak <= .091);
  const loud = run(engine,signal(rate,.99));
  assert.ok(Math.max(...loud) < .71);
  const noise = run(new VoiceEngine(rate),signal(rate,.005));
  assert.ok(Math.max(...noise.slice(-4800)) < .0051);
  const rumble = Float32Array.from({length:rate},(_,i)=>.1*Math.sin(2*Math.PI*20*i/rate));
  assert.ok(Math.max(...run(new VoiceEngine(rate),rumble).slice(-4800)) < .012);
});

test('each mix has independent protection and linked stereo gain across render blocks', () => {
  for (const hz of [44100,48000]) {
    const hot = new MixLimiter(hz), quiet = new MixLimiter(hz);
    for (let i=0; i<60; i++) {
      const input = [new Float32Array(128).fill(2),new Float32Array(128).fill(-.5)];
      const output = [new Float32Array(128),new Float32Array(128)];
      hot.process(input,output);
      assert.ok(output[0].every((x,j)=>Math.abs(x)<.87 && x===-4*output[1][j]));
      quiet.process([input[1],input[1]],output);
      if (i>=2) assert.ok(output[0].every(x=>x===-.5));
    }
    assert.ok(hot.gain < .42 && quiet.gain === 1);
  }
});
