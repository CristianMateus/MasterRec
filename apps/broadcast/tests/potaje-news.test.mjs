import test from 'node:test';
import assert from 'node:assert/strict';
import { drawNews, introSettings } from '../web/potaje-news.mjs';
import { segmentEntry } from '../web/episodes.mjs';

test('Los ajustes preparados prevalecen sobre la escena y el proyecto', () => {
  const scene = {intro:true,subtitle:'Calle'};
  assert.deepEqual(introSettings({},undefined,'Hoy'),{enabled:false,subtitle:'Hoy'});
  assert.deepEqual(introSettings(scene,{intro:'scene'},'Hoy'),{enabled:true,subtitle:'Calle'});
  assert.deepEqual(introSettings(scene,{intro:'off',subtitle:'Noticias'}),{enabled:false,subtitle:'Noticias'});
  assert.equal(introSettings({}, {intro:'on'}).enabled,true);
  const episode = {entry:{kind:'fade',ms:500}};
  assert.deepEqual(segmentEntry(episode,{entry:{kind:'episode'}}),episode.entry);
  assert.equal(segmentEntry(episode,{entry:{kind:'cut'}}).kind,'cut');
});

test('Potaje News fija el subtítulo al comenzar y permite dejarlo vacío', () => {
  const intro = introSettings({intro:true,subtitle:'  Hoy en Potaje  '});
  const labels = [];
  const c = new Proxy({canvas:{},fillText: text => labels.push(text)},{
    get: (target,key) => target[key] ?? (() => {})
  });
  {
    for (const [width,height] of [[1280,720],[720,1280]]) {
      c.canvas = {width,height};
      labels.length = 0;
      drawNews(c,2,intro.subtitle);
      assert.equal(labels.at(-1),'Hoy en Potaje');
    }
    labels.length = 0;
    drawNews(c,2);
    assert.equal(labels.at(-1),'NEWS');
  }
});
