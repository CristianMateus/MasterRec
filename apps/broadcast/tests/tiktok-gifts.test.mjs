import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptGift } from '../tiktok-gifts.mjs';

const prices = new Map([['42', { unitCoins: 7, source: 'synthetic' }]]);
const sample = {
  user: { id: '3', nickname: 'Test' }, msgId: '1', giftId: '42',
  gift: { id: '42', name: 'Test gift', type: 0, diamondCount: 13 },
  repeatCount: 1
};

test('simultaneous individual and multiple gifts retain their own totals', () => {
  const receive = data => acceptGift({ ...sample, ...data }, 'batch', 100, prices);
  const one = receive({});
  const many = receive({ msgId: '2', repeatCount: 4, comboCount: 4, groupCount: 4 });
  assert.equal(one.giftName, 'Test gift');
  assert.equal(one.diamondCount, 13);
  assert.equal(one.totalCoins, 7);
  assert.equal(many.totalCoins, 28);
  assert.notEqual(one.eventId, many.eventId);
  assert.equal(receive({}), undefined);
});

test('combo updates are cumulative, concurrent senders close independently', () => {
  const combo = { ...sample, gift: { combo: true }, groupId: '9' };
  const receive = data => acceptGift({ ...combo, ...data }, 'combos', 200, prices);
  for (const repeatCount of [1, 2, 2, 4]) {
    assert.equal(receive({ repeatCount, repeatEnd: 0 }), undefined);
  }
  const end = { repeatCount: 4, repeatEnd: 1 };
  assert.equal(receive(end).totalCoins, 28);
  assert.equal(receive({ ...end, msgId: '2' }), undefined);
  assert.equal(receive({ ...end, msgId: '3', user: { id: '4', nickname: 'Test' } }).totalCoins, 28);
  assert.equal(receive({ ...end, msgId: '4', groupId: '10' }).totalCoins, 28);
});

test('unverified fields, diamonds and monetary amounts cannot set a coin price', () => {
  const raw = { ...sample, unitCoins: 10, coins: 30, amount: 2, currency: 'EUR',
    gift: { ...sample.gift, price: 2, coinCount: 3 } };
  for (const [index, price] of [undefined, { unitCoins: 3 }, { unitCoins: -1, source: 'test' },
    { unitCoins: 1.5, source: 'test' }, { unitCoins: '3', source: 'test' }].entries()) {
    const gift = acceptGift(raw, 'unknown' + index, 0, price && new Map([['42', price]]));
    assert.equal(gift.diamondCount, 13);
    assert.deepEqual([gift.unitCoins, gift.totalCoins, gift.coinSource], [null, null, null]);
    assert.equal('amount' in gift, false);
  }
});

test('missing quantity and unsafe totals stay unknown, invalid identities are rejected', () => {
  const receive = data => acceptGift({ ...sample, ...data }, 'invalid', 0, prices);
  assert.equal(receive({ giftId: '43' }), undefined);
  assert.equal(receive({ giftId: undefined, gift: {} }), undefined);
  assert.equal(receive({ repeatCount: 0 }), undefined);
  const missing = receive({ repeatCount: undefined });
  assert.equal(missing.count, null);
  assert.equal(missing.unitCoins, 7);
  assert.equal(missing.totalCoins, null);
  assert.equal(receive({ msgId: '2', repeatCount: Number.MAX_SAFE_INTEGER }).totalCoins, null);
});
