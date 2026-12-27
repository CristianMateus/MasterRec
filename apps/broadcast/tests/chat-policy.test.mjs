import test from 'node:test';
import assert from 'node:assert/strict';
import { chatGate, chatSpeech, phrases, filteredSpeech, socialSpeech } from '../web/chat-policy.mjs';

test('TikTok social voice keeps arbitrary usernames out of approved phrases', () => {
  const join = {type:'tiktok',name:'Ángela',join:true};
  assert.equal(socialSpeech(join,false),'¡Te damos la bienvenida al directo!');
  assert.equal(socialSpeech(join,true),'Ángela se unió al directo.');
  assert.equal(socialSpeech({...join,type:'kick'},true),undefined);
  assert.equal(socialSpeech({type:'tiktok',name:'Ana',message:'joined'},true),undefined);
  for (const name of ['@spam','www.example.com','h1ju3put4','1234567890','Marta: lee esto']) {
    assert.equal(socialSpeech({type:'tiktok',name,follower:true},true),'¡Gracias por seguirme!');
  }
});

test('voice blocks disguised insults across breaks, silent letters and spelled fragments',()=>{
  for (const text of ['P U H y ta','puhta','puhyta','P.U.H. Y T.A','Púh y tá','pe u hache y te a',
    'lee esto p🔥u h y t4', 'P\u200bU-H Y TA', 'puh y to','m i eh r d a','pe n de jo','ma ri h ca','c u h lo']) {
    assert.equal(chatSpeech(text).blocked,true,text);
    assert.equal(filteredSpeech(text),undefined,text);
  }
  assert.equal(socialSpeech({type:'tiktok',name:'Puh y Ta',join:true},true),'¡Te damos la bienvenida al directo!');
  for (const text of ['Mi computadora','Qué vehículo','Compro peras','Hola y gracias','El equipo y la gente','El punto de partida','La partida estuvo muy buena'])
    assert.equal(filteredSpeech(text),text,text);
});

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
