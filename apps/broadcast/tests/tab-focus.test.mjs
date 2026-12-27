import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTabFocus } from '../tab-focus.mjs';

test('TikTok limits joins to its room, and a channel change revokes the capability',async()=>{
  const {studio,extension}=createTabFocus();
  const {id,code}=studio({action:'pair',tiktok:true});
  const {key}=extension({action:'claim',code,tiktok:true},'ext');
  const ask=async payload=>{
    const result=studio({action:'chat',id});
    const {requests}=await extension({action:'wait',keys:[key]},'ext',new EventEmitter());
    extension({action:'ack',...requests[0],...payload},'ext');
    return result;
  };
  assert.deepEqual(await ask({ok:true,background:true,events:[{name:'A',join:true},{name:'B',join:true,follow:true}]}),
    {ready:true,ok:true,background:true,events:[{name:'A',message:'',join:true,follow:false},{name:'B',message:'',follow:true}]});
  assert.equal((await ask({wrongRoom:true})).ok,false);
  assert.deepEqual(studio({action:'chat',id}),{ready:false});
  assert.deepEqual(extension({action:'wait',keys:[key]},'ext'),{active:[]});
});

test('only the paired extension can report that the LIVE tab was closed',()=>{
  const {studio,extension}=createTabFocus();
  const {id,code}=studio({action:'pair',tiktok:true});
  const {key}=extension({action:'claim',code,tiktok:true},'ext');
  extension({action:'closed',key},'other');
  assert.equal(studio({action:'status',id}).ready,true);
  extension({action:'closed',key},'ext');
  assert.equal(studio({action:'status',id}).ready,false);
});

test('Kick tiene enlace propio y no acepta seguidores ni estadísticas de TikTok',async()=>{
  const {studio,extension}=createTabFocus();
  const {id,code}=studio({action:'pair',kick:true});
  assert.deepEqual(extension({action:'claim',code,tiktok:true},'ext'),{});
  const {key}=extension({action:'claim',code,kick:true},'ext');
  assert.ok(key);
  assert.equal(studio({action:'chat',id}).ready,false);
  const result=studio({action:'kick-chat',id});
  const {requests}=await extension({action:'wait',keys:[key]},'ext',new EventEmitter());
  extension({action:'ack',...requests[0],ok:true,events:[{name:'Demo',message:'!voto 2',follow:true,join:true}],stats:{likes:10}},'ext');
  assert.deepEqual(await result,{ready:true,ok:true,events:[{name:'Demo',message:'!voto 2',follow:false}]});
  studio({action:'release',id});
});

test('music pairing is opt-in and isolated from focus, limits metadata and rejects other origins', async () => {
  const { studio, extension } = createTabFocus();
  const { code, id } = studio({ action: 'pair', music: true });
  assert.deepEqual(extension({ action: 'claim', code }, 'first'), {});
  const { key } = extension({ action: 'claim', code, music: true }, 'first');
  assert.ok(key);
  assert.equal(studio({ action: 'focus', id }).ready, false);
  const waiting = extension({ action: 'wait', keys: [key] }, 'first', new EventEmitter());
  const result = studio({ action: 'song', id });
  const [request] = (await waiting).requests;
  extension({ action: 'ack', ...request, ok: true, song: { title: 'wrong' } }, 'second');
  extension({ action: 'ack', ...request, ok: true, song: { title: ' A  B ', artist: 'x'.repeat(500), extra: true } }, 'first');
  assert.deepEqual(await result, { ready: true, ok: true, song: { title: 'A B', artist: 'x'.repeat(120) } });
  studio({ action: 'release', id });
  assert.equal(studio({ action: 'song', id }).ready, false);
});

test('only the paired extension can receive and acknowledge a focus request', async () => {
  const { studio, extension } = createTabFocus();
  const { code, id } = studio({ action:'pair' });
  assert.equal(studio({ action:'status', id }).ready, false);
  const { key } = extension({ action:'claim', code }, 'first');
  assert.ok(key);
  assert.notEqual(key, code);
  assert.deepEqual(extension({ action:'claim', code }, 'second'), {});
  assert.deepEqual(extension({ action:'wait', keys:[key] }, 'second'), { active:[] });
  const waiting = extension({ action:'wait', keys:[key] }, 'first', new EventEmitter());
  const result = studio({ action:'focus', id });
  const { requests } = await waiting;
  assert.equal(requests.length, 1);
  extension({ action:'ack', ...requests[0], ok:false }, 'second');
  extension({ action:'ack', ...requests[0], ok:true }, 'first');
  assert.equal((await result).ok, true);
  studio({ action:'release', id });
  assert.equal(studio({ action:'focus', id }).ready, false);
});

test('disconnect cancels pending activation and removes its capability', async () => {
  const { studio, extension } = createTabFocus();
  const { id, code } = studio({action:'pair'});
  const { key } = extension({action:'claim',code},'local');
  const result = studio({ action:'focus', id });
  studio({action:'release', id});
  assert.equal((await result).ok, false);
  assert.deepEqual(extension({action:'wait',keys:[key]},'local'),{active:[]});
});
