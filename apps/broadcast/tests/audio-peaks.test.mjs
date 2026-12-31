import test from 'node:test';
import assert from 'node:assert/strict';
import { reading } from '../web/audio-peaks.mjs';

test('silencio, umbral, saturación, retención e histéresis', () => {
  const level = db => 10 ** (db/20);
  assert.equal(reading(null,0,-3,0).db,-Infinity);
  const warning = reading(null,level(-2.9),-3,0);
  assert.equal(warning.state,'warn');
  assert.equal(reading(warning,0,-3,1499),warning);
  assert.equal(reading(warning,level(-3.5),-3,1500).state,'warn');
  assert.equal(reading(warning,level(-4.1),-3,1500).state,'ok');
  assert.equal(reading(warning,level(-2.9),-1,50).state,'ok');
  const clip = reading(warning,1,-3,100);
  assert.equal(clip.state,'clip');
  assert.equal(reading(clip,.99,-3,1500),clip);
  assert.equal(reading(clip,0,-3,1600).state,'ok');
});

test('picos de una muestra, canales en contrafase y coste del análisis estéreo', async () => {
  let Processor;
  const reports = [];
  globalThis.sampleRate = 48000;
  globalThis.AudioWorkletProcessor = class { port = {postMessage: peak => reports.push(peak)}; };
  globalThis.registerProcessor = (name,type) => { if (name === 'masterrec-peak') Processor = type; };
  await import('../web/voice-processor.mjs?peaks');
  const meter = new Processor();
  const left = new Float32Array(128), right = new Float32Array(128);
  const inputs = [[left,right]];
  right[77] = -1;
  meter.process(inputs);
  right.fill(0);
  for (let i=0;i<18;i++) meter.process(inputs);
  assert.deepEqual(reports,[1]);
  left.fill(.75);
  right.fill(-.75);
  meter.process(inputs);
  meter.port.onmessage();
  assert.equal(reports.at(-1),.75);
  const start = performance.now();
  for (let i=0;i<37500;i++) meter.process(inputs);
  console.log('ms de análisis por segundo estéreo a 48 kHz, sin transporte', (performance.now()-start)/100);
});
