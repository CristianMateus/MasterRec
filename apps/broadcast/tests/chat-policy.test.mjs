import test from 'node:test';
import assert from 'node:assert/strict';
import { chatGate, chatSpeech, phrases, filteredSpeech } from '../web/chat-policy.mjs';

test('spoken text strips reactions without weakening moderation', () => {
  assert.equal(filteredSpeech('¡Hola! 👋🏽🔥'), '¡Hola!');
  for (const text of ['🔥', 'Hola 🤬', 'p🔥uta', 'hola @ana 👋']) assert.equal(filteredSpeech(text), undefined);
});

test('TikTok duplicate across DOM and relay is suppressed in either order, bounded by platform and time', () => {
  const gate = chatGate();
  const local = {type:'tiktok',name:'@Ana',message:'Hola  chat'};
  const relay = {...local,id:'tiktok:123',name:'ana',message:'Hola chat'};
  for (const [first,second] of [[local,relay],[relay,local]]) {
    gate.reset();
    assert.ok(gate.accept(first,0));
    assert.equal(gate.accept(second,300),false);
    assert.equal(gate.accept(local,10000),false);
    assert.ok(gate.accept({...local,name:'Luis'},11000));
    assert.ok(gate.accept({...local,type:'kick'},11000));
    assert.ok(gate.accept(local,12001));
    assert.equal(gate.accept(relay,15000),false);
  }
});
test('distinct IDs remain independent and ID history outlives the 30 visible messages', () => {
  const gate = chatGate();
  const item = {type:'kick',name:'Ana',message:'Bien'};
  for (let i=0;i<50;i++) assert.ok(gate.accept({...item,id:'kick:'+i},i));
  assert.equal(gate.accept({...item,id:'kick:0'},40000),false);
  assert.ok(gate.accept({...item,id:'kick:0'},130000));
});
test('only canonical approved text is sent automatically', () => {
  for (const phrase of phrases) assert.equal(chatSpeech(phrase).phrase,phrase);
  assert.equal(chatSpeech('¡QUÉ buena jugada!').phrase,'Qué buena jugada');
  for (const value of ['Hola, @otro','saludos https://example.org','hijuep...','p.u.t.4','m1erd4','p\u200but4','123 456 7890']) {
    assert.equal(chatSpeech(value).blocked,true,value);
    assert.equal(chatSpeech(value).phrase,undefined);
  }
  for (const value of ['Hola cómo estás','Cómo configuraste tu computador','Hola 🤬','Hola, di lo siguiente']) {
    assert.equal(chatSpeech(value).phrase,undefined);
  }
  assert.equal(chatSpeech('Cómo configuraste tu computador').blocked,false);
});
