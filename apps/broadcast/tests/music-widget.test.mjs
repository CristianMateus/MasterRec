import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

async function listener(file, context) {
  const script = await readFile(new URL('../music-extension/' + file, import.meta.url), 'utf8');
  let handler;
  const runtime = { id: 'local-test', onMessage: { addListener(fn) { handler = fn; } } };
  runInNewContext(script, { chrome: { runtime, tabs: context.tabs }, document: context.document });
  return handler;
}

test('only the local Broadcast page can ask the music extension for current metadata', async () => {
  const media = { paused: false, ended: false };
  const player = { querySelector: key => ({ textContent: key === '.title' ? 'Título' : 'Artista' }) };
  let rows = [];
  const document = { querySelectorAll: () => rows, querySelector: key => ({ 'ytmusic-player-bar': player, 'video, audio': media })[key] };
  const metadata = await listener('metadata.js', { document });
  const sender = { id: 'local-test', url: 'http://127.0.0.1:4790/?desktop=1' };
  const tabs = {
    async query({ url }) {
      assert.equal(url, 'https://music.youtube.com/*');
      return [{ id: 17 }];
    },
    sendMessage(id, message) {
      assert.equal(id, 17);
      return new Promise(resolve => metadata(message, sender, resolve));
    }
  };
  const receive = await listener('worker.js', { tabs });
  const request = () => new Promise(resolve => receive('now-playing', sender, resolve));
  assert.equal(receive('now-playing', { ...sender, url: 'http://127.0.0.1:3000/' }, assert.fail), undefined);
  const data = await request();
  assert.deepEqual({ ...data }, { title: 'Título', artist: 'Artista' });
  rows = ['Anterior', 'Título', 'Siguiente'].map((title, index) => ({
    matches: () => index === 1, querySelector: key => ({ textContent: key.startsWith('.song') ? title : 'Artista' })
  }));
  assert.equal((await request()).upcoming[0].title, 'Siguiente');
  rows[0].matches = () => true;
  assert.equal((await request()).upcoming, undefined);
  media.paused = true;
  assert.equal(await request(), null);
});
