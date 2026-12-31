import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTabFocus } from '../tab-focus.mjs';

test('only a confirmed music player accepts bounded commands, discarded on reader failure', async () => {
  const {studio,extension} = createTabFocus();
  const {code,id} = studio({action:'pair',music:true});
  const {key} = extension({action:'claim',music:true,code},'reader');
  const player = {id:'12345678-1234-1234-1234-123456789abc',volume:52,muted:false};
  const change = data => studio({action:'music-control',id,control:{id:player.id,...data}}).ok;
  const wait = () => extension({action:'wait',keys:[key]},'reader',new EventEmitter());
  assert.equal(change({muted:true}),false);
  const first = studio({action:'song',id});
  const [read] = (await wait()).requests;
  extension({action:'ack',...read,ok:true,player},'reader');
  assert.deepEqual((await first).player,player);
  for (const invalid of [{volume:-1},{volume:101},{volume:0.5},{muted:1},{id:'old',volume:10}])
    assert.equal(change(invalid),false);
  const next = studio({action:'song',id});
  assert.equal(change({volume:0}),true);
  const [write] = (await wait()).requests;
  assert.equal(write.musicControl.volume,0);
  assert.equal(write.musicControl.id,player.id);
  extension({action:'ack',...write,ok:false,player},'reader');
  assert.equal((await next).player,undefined);
  assert.equal(change({volume:42}),false);
});

test('transport controls require the paired player and current track and run once', async () => {
  const {studio,extension} = createTabFocus();
  const {code,id} = studio({action:'pair',music:true});
  const {key} = extension({action:'claim',music:true,code},'reader');
  const player = {id:'12345678-1234-1234-1234-123456789abc',track:'22345678-1234-1234-1234-123456789abc',
    volume:45,muted:false,paused:false,canSkip:true};
  const wait = () => extension({action:'wait',keys:[key]},'reader',new EventEmitter());
  const change = (transport,track=player.track) =>
    studio({action:'music-control',id,control:{id:player.id,transport,track}}).ok;
  const first = studio({action:'song',id});
  const [read] = (await wait()).requests;
  extension({action:'ack',...read,ok:true,player},'reader');
  assert.deepEqual((await first).player,player);
  assert.equal(change('skip','old'),false);
  assert.equal(change('resume'),false);
  assert.equal(change('other'),false);
  const pending = studio({action:'song',id});
  assert.equal(change('skip'),true);
  assert.equal(change('skip'),false);
  const [sent] = (await wait()).requests;
  assert.equal(sent.musicControl.transport,'skip');
  assert.equal(sent.musicControl.track,player.track);
  assert.ok(sent.musicControl.token);
  extension({action:'ack',...sent,ok:true,player:{...player,canSkip:false,paused:true}},'reader');
  await pending;
  assert.equal(change('skip'),false);
  assert.equal(change('pause'),false);
  assert.equal(change('resume'),true);
  studio({action:'release',id});
});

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
  const {studio,extension,avatarKick}=createTabFocus();
  const {id,code}=studio({action:'pair',kick:true});
  assert.deepEqual(extension({action:'claim',code,tiktok:true},'ext'),{});
  const {key}=extension({action:'claim',code,kick:true},'ext');
  assert.ok(key);
  assert.equal(studio({action:'chat',id}).ready,false);
  const result=studio({action:'kick-chat',id});
  const {requests}=await extension({action:'wait',keys:[key]},'ext',new EventEmitter());
  extension({action:'ack',...requests[0],ok:true,events:[{name:'Demo',message:'!voto 2',follow:true,join:true}],stats:{likes:10}},'ext');
  assert.deepEqual(await result,{ready:true,ok:true,events:[{name:'Demo',message:'!voto 2',follow:false}]});
  assert.equal(avatarKick().total,1);
  assert.deepEqual(Object.keys(avatarKick()).sort(),['session','total']);
  studio({action:'release',id});
  assert.equal(avatarKick(),undefined);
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

test('music requests stay on their paired link, serialize choices and ignore stale replies', async () => {
  const {studio,extension} = createTabFocus();
  const {code,id} = studio({action:'pair',music:true});
  const {key} = extension({action:'claim',code,music:true},'paired');
  const request = control => studio({action:'music-request',id,control});
  const wait = () => extension({action:'wait',keys:[key]},'paired',new EventEmitter());
  const search = request({query:'  Tema  '});
  const [{musicJob}] = (await wait()).requests;
  assert.equal(musicJob.query,'Tema');
  assert.equal(request({query:'Otro'}).error,'busy');
  const choice = '12345678-1234-1234-1234-123456789012';
  const result = {action:'music-result',key,serial:musicJob.token,musicResult:{matches:[{choice,title:'Tema',artist:'Ana',secret:'ignore'}]}};
  extension(result,'wrong');
  assert.equal(request({choice}).error,'busy');
  extension(result,'paired');
  assert.deepEqual(await search,{matches:[{choice,title:'Tema',artist:'Ana',detail:''}]});
  const add = request({choice});
  const [next] = (await wait()).requests;
  assert.equal(next.musicJob.choice,choice);
  extension({...result,musicResult:{added:true}},'paired');
  assert.equal(request({choice}).error,'busy');
  studio({action:'release',id});
  assert.equal((await add).error,'timeout');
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
