import test from 'node:test';
import assert from 'node:assert/strict';
import { createCoinJar } from '../web/coin-jar.mjs';
import { acceptGift } from '../tiktok-gifts.mjs';

test('Coin Jar consumes M10 once, keeps exact totals and isolates previews', t => {
  const elements = {};
  const $ = id => elements[id] ??= {};
  let saved;
  const previous = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{ configurable:true, value:{
    getItem: () => saved, setItem: (_, value) => { saved = value; }
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  const jar = createCoinJar($);
  jar.enterRoom('jar');
  const data = { user:{ nickname:'Luna' }, giftId:'1', repeatCount:8, repeatEnd:1,
    gift:{ type:1, name:'Rosa', diamondCount:99 }, groupId:'22', msgId:'33' };
  const catalog = new Map([['1',{unitCoins:150,source:'test'}]]);
  const gift = acceptGift(data,'jar',0,catalog);
  jar.receive(gift);
  jar.enterRoom('jar');
  jar.receive(gift);
  assert.equal(JSON.parse(saved).live,'1200');
  jar.receive({ ...gift,eventId:'unknown',totalCoins:null });
  assert.match($('#jar-status').textContent,/no disponible/);
  jar.receive({ ...gift,eventId:null });
  const snapshot = saved;
  $('#jar-finish').onclick();
  $('#jar-sample').onclick();
  jar.tick(6000);
  assert.equal(saved,snapshot);
  for (let i=0;i<100;i++) jar.receive({ ...gift,eventId:'burst'+i,totalCoins:Number.MAX_SAFE_INTEGER });
  const exact = String(1200n+100n*BigInt(Number.MAX_SAFE_INTEGER));
  assert.equal(JSON.parse(saved).live,exact);
  const restored = createCoinJar($);
  restored.receive(gift);
  restored.enterRoom('next');
  assert.equal(JSON.parse(saved).general,exact);
  assert.equal(JSON.parse(saved).live,'0');
});
