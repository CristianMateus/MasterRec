import test from 'node:test';
import assert from 'node:assert/strict';
import { chatRequest, drawRequests, readRequests } from '../web/song-requests.mjs';

test('only complete TikTok and Kick music commands produce queue entries',()=>{
  const item={type:'kick',name:'Luna',message:'-musica:cancion:"  Sol   y mar  "'};
  const entry={title:'Sol y mar',artist:'',fan:'Luna'};
  assert.deepEqual(chatRequest(item),entry);
  assert.deepEqual(chatRequest({...item,type:'tiktok',message:'-Música: Canción: “Sol y mar”'}),entry);
  assert.deepEqual(chatRequest({...item,type:'tiktok',message:'musica-cancion:"my name is mud"'}),
    {title:'my name is mud',artist:'',fan:'Luna'});
  for (const message of ['-musica:cancion:"  "','-musica:cancion:"\u200b"', '-musica:cancion:Sol',
    'hola '+item.message,item.message+' texto',item.message+item.message,'-musica:cancion:"'+'x'.repeat(121)+'"'])
    assert.equal(chatRequest({...item,message}),undefined);
  for (const fields of [{name:''},{type:'youtube'},{join:true},{follower:true},{message:null}])
    assert.equal(chatRequest({...item,...fields}),undefined);
});

test('the linked queue pins the next title and moves two smaller rows without changing order', () => {
  const items = Array.from({length:5}, (_,i) => ({title:'Tema ' + i}));
  const titles = time => {
    const labels = [];
    const ctx = new Proxy({ fillText: label => labels.push(label) }, {get:(obj,key)=>obj[key]??(()=>{})});
    drawRequests(ctx,0,0,420,340,items,false,time);
    return labels.filter(t => t.startsWith('Tema'));
  };
  assert.deepEqual(titles(0),['Tema 0','Tema 1','Tema 2']);
  assert.deepEqual(titles(6000),['Tema 0','Tema 2','Tema 3']);
  assert.deepEqual(titles(12000),['Tema 0','Tema 3','Tema 4']);
  assert.deepEqual(titles(18000),['Tema 0','Tema 4','Tema 1']);
  assert.deepEqual(titles(24000),titles(0));
});

test('Older projects and invalid requests do not populate the queue', () => {
  assert.deepEqual(readRequests(undefined), []);
  assert.deepEqual(readRequests([null, {}, { title: '  ' }, { title: ' Uno ', fan: 2 }]),
    [{ title: 'Uno', artist: '', fan: '' }]);
});

test('Drawing is repeatable across outputs, hides empty lists and shows overflow', () => {
  const items = Array.from({ length: 7 }, (_, i) => ({ title: 'Tema ' + i, fan: '@fan' }));
  const labels = [];
  const ctx = new Proxy({ fillText: label => labels.push(label) }, { get: (obj, key) => obj[key] ?? (() => {}) });
  drawRequests(ctx, 0, 0, 640, 480, [], false);
  assert.deepEqual(labels, []);
  for (const [w, h] of [[600, 490], [820, 630]]) {
    labels.length = 0;
    drawRequests(ctx, 0, 0, w, h, items, true, 0, false);
    assert.ok(labels.includes('+4 más') && labels.includes('▶') && labels.includes('Pidió @fan'));
    assert.deepEqual(labels.filter(text => text.startsWith('Tema')), items.slice(0, 3).map(item => item.title));
  }
});

test('slash commands accept both platforms and optional quotes', () => {
  for (const type of ['tiktok', 'kick']) {
    const request = message => chatRequest({type, name:'Luna', message});
    for (const [message, title] of [
      ['/musica:Mud','Mud'], ['/music:Phill collins','Phill collins'],
      ['/cancion:Till the bell tows','Till the bell tows'],
      [' /MÚSICA : “ Sol   y mar ” ', 'Sol y mar'], ['/CANCIÓN: "Mud"', 'Mud'],
      [' /  CANCIO\u0301N  :  Un   día  ', 'Un día'], ['/ MUSIC : "A B"', 'A B']
    ]) assert.deepEqual(request(message), {title, artist:'', fan:'Luna'});
    for (const message of ['/music: ', '/musica:""', '/cancion: “ ”', '/music:\u200b',
      '/music:"Mud', '/music:"Mud" extra', '/music:'+'a'.repeat(121)]) assert.equal(request(message), undefined);
  }
});
