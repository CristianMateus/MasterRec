import test from 'node:test';
import assert from 'node:assert/strict';
import {videoPacket} from '../web/gpu-window.mjs';
import {header} from '../web/local-recorder.mjs';

test('GPU window carries one ordered AVC access unit and its 30 fps timestamp',()=>{
  for (const frame of [0,1,2,3,59,60,90000]) {
    const key=frame%30===0;
    const input=Uint8Array.of(0,0,0,1,key?0x65:0x41);
    const data=videoPacket({type:key?'key':'delta',byteLength:input.length,copyTo:dest=>dest.set(input)},frame);
    const view=new DataView(data.buffer);
    assert.equal(view.getUint32(0),0x1f43b675);
    assert.equal(view.getUint32(4)-0x10000000,data.length-8);
    assert.equal(view.getUint32(10),Math.round(frame*1000/30));
    assert.equal(view.getUint32(15)-0x10000000,input.length+4);
    assert.equal(data[19],0x81);
    assert.equal(view.getUint16(20),0);
    assert.equal(data[22],key?128:0);
    assert.deepEqual(data.subarray(23),input);
  }
});

test('native projector excludes audio and local recordings retain it',async()=>{
  const args=[1080,1920,Uint8Array.of(1,77,0,40)];
  const video=await header(...args,false).text();
  assert.match(video,/V_MPEG4\/ISO\/AVC/);
  assert.doesNotMatch(video,/A_PCM/);
  assert.match(await header(...args).text(),/A_PCM/);
});
