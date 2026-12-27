import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createTabFocus} from '../tab-focus.mjs';

const origin='chrome-extension://'+'a'.repeat(32);
const other='chrome-extension://'+'b'.repeat(32);
const room='/@fixture/live';
function identify() {
  const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
  return {
    publicKey:publicKey.export({format:'der',type:'spki'}).toString('base64'),
    answer:challenge=>sign('sha256',Buffer.from(challenge),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64')
  };
}

test('TikTok reopens with the original profile only and issues independent session keys',()=>{
  const profile=identify(), first=createTabFocus();
  const {code,id}=first.studio({action:'pair',tiktok:true});
  const claim={action:'claim',code,tiktok:true,publicKey:profile.publicKey,room};
  assert.deepEqual(first.extension({...claim,room:'/bad'},origin),{});
  const {key,bindingId}=first.extension(claim,origin);
  assert.ok(key && bindingId);
  assert.deepEqual(first.extension(claim,origin),{});
  first.extension({action:'closed',key},origin);
  const {waiting,binding}=first.studio({action:'chat',id});
  assert.ok(waiting);
  assert.deepEqual(binding,{origin,id:bindingId,room,publicKey:profile.publicKey});
  const {studio,extension}=createTabFocus();
  assert.deepEqual(studio({action:'restore',kick:true,binding}),{});
  assert.deepEqual(studio({action:'restore',tiktok:true,binding:{...binding,publicKey:'bad'}}),{});
  const restored=studio({action:'restore',tiktok:true,binding});
  const ask={action:'challenge',bindingId};
  assert.deepEqual(extension(ask,other),{});
  const answer={action:'resume',bindingId,room};
  const challenge=extension(ask,origin).challenge;
  assert.deepEqual(extension({...answer,signature:identify().answer(challenge)},origin),{});
  const signature=profile.answer(extension(ask,origin).challenge);
  assert.deepEqual(extension({...answer,room:'/@other/live',signature},origin),{});
  assert.deepEqual(extension({...answer,signature},other),{});
  const fresh=extension({...answer,signature},origin);
  assert.ok(fresh.key && fresh.key!==key);
  assert.deepEqual(extension({...answer,signature},origin),{});
  assert.deepEqual(extension({action:'wait',keys:[key]},origin),{active:[]});
  studio({action:'release',id:restored.id});
  assert.deepEqual(extension(ask,origin),{});
});

test('Kick and Music restore independently and cannot exchange rooms or capabilities',async()=>{
  const first=createTabFocus(), second=createTabFocus();
  const sessions=[];
  for (const [service,room,action,wrong] of [
    ['kick','kick:fixture','kick-chat','song'],
    ['music','music.youtube.com','song','kick-chat']
  ]) {
    const profile=identify(), flags={[service]:true};
    const {code,id}=first.studio({action:'pair',...flags});
    const claim={action:'claim',code,...flags,publicKey:profile.publicKey};
    assert.deepEqual(first.extension({...claim,room:'/@fixture/live'},origin),{});
    const {key,bindingId}=first.extension({...claim,room},origin);
    first.extension({action:'closed',key},origin);
    const {binding}=first.studio({action,id});
    assert.equal(binding.id,bindingId);
    assert.deepEqual(second.studio({action:'restore',tiktok:true,binding}),{});
    const restored=second.studio({action:'restore',...flags,binding});
    assert.deepEqual(second.studio({action:wrong,id:restored.id}),{ready:false});
    const ask={action:'challenge',bindingId};
    assert.deepEqual(second.extension(ask,other),{});
    const signature=profile.answer(second.extension(ask,origin).challenge);
    const {key:fresh}=second.extension({action:'resume',room,bindingId,signature},origin);
    assert.ok(fresh && fresh!==key);
    sessions.push({id:restored.id,ask,key:fresh});
  }
  const [kick,music]=sessions;
  second.studio({action:'release',id:kick.id});
  assert.deepEqual(second.extension(kick.ask,origin),{});
  const response=second.studio({action:'song',id:music.id});
  const {requests}=await second.extension({action:'wait',keys:[kick.key,music.key]},origin,{once(){},off(){}});
  assert.equal(requests.length,1);
  assert.equal(requests[0].key,music.key);
  second.extension({action:'ack',...requests[0],ok:true,song:{title:'Prueba'}},origin);
  assert.equal((await response).song.title,'Prueba');
});

test('desktop opens one paired site only on request and ignores arbitrary URLs',async()=>{
  const opened=[];
  const {studio,extension}=createTabFocus(async url=>{opened.push(url);});
  for (const [service,room,target] of [
    ['kick','kick:fixture','https://kick.com/popout/fixture/chat'],
    ['music','music.youtube.com','https://music.youtube.com/'],
    ['tiktok','/@fixture/live','https://www.tiktok.com/@fixture/live']
  ]) {
    const flag={[service]:true};
    const {id,code}=studio({action:'pair',...flag});
    const open={action:'open',id,...flag,url:'https://invalid.example/'};
    assert.deepEqual(await studio(open),{});
    const {key}=extension({action:'claim',code,room,...flag,publicKey:identify().publicKey},origin);
    assert.deepEqual(await studio(open),{pending:true});
    extension({action:'closed',key},origin);
    assert.deepEqual(await studio({...open,[service]:false}),{});
    assert.deepEqual(await studio({...open,action:'address'}),{url:target});
    assert.deepEqual(opened,[]);
    assert.deepEqual(await studio(open),{opened:true});
    assert.deepEqual(await studio(open),{pending:true});
    studio({action:'release',id});
    assert.deepEqual(await studio(open),{});
    assert.deepEqual(opened.splice(0),[target]);
  }
});
