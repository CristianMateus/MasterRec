import test from 'node:test';
import assert from 'node:assert/strict';
import { cluster, header, localRecorder, directRecordingSource } from '../web/local-recorder.mjs';

test('the live Matroska stream contains video and stereo PCM track metadata',async()=>{
  const bytes=Buffer.from(await header(1080,1920,new Uint8Array([1,77,0,40])).arrayBuffer());
  assert.equal(bytes.readUInt32BE(0),0x1a45dfa3);
  assert.ok(bytes.includes('V_MPEG4/ISO/AVC'));
  assert.ok(bytes.includes('A_PCM/INT/LIT'));
});
test('blocks in each cluster are ordered by PTS even when audio arrives first',async()=>{
  const body=Buffer.from(await cluster([
    {ms:3600020,id:2,key:true,data:Buffer.from('stereo')},
    {ms:3600000,id:1,key:false,data:Buffer.from('picture')}
  ]).arrayBuffer());
  assert.equal(body.readUInt32BE(0),0x1f43b675);
  const a=body.indexOf('stereo'),v=body.indexOf('picture');
  assert.ok(a>v && v>0);
  assert.equal(body.readUInt16BE(a-3),20);
  assert.equal(body.readUInt16BE(v-3),0);
  assert.equal(body[a-1],128);
  assert.equal(body[v-1],0);
});
test('unsupported devices fall back before writing any packets',async()=>{
  assert.equal(await localRecorder({width:1080,height:1920},undefined,20000000),null);
});

test('a matching clean window feeds local recording and clips only while available', () => {
  const clean = {width:1080,height:1920};
  const session = {mode:'record',context:{canvas:{...clean}},recorder:{requestFrame(){}}};
  for (const clip of [true,false]) {
    session.clip = clip;
    assert.equal(directRecordingSource(session, clean), clean);
    assert.equal(directRecordingSource(session, null), null);
    assert.equal(directRecordingSource(session, {...clean,width:720}), null);
    assert.equal(directRecordingSource(session, {...clean,height:1280}), null);
    for (const override of [{intro:{}},{mode:'both'},{mode:'stream'},{recorder:{}}])
      assert.equal(directRecordingSource({...session,...override}, clean), null);
  }
});
