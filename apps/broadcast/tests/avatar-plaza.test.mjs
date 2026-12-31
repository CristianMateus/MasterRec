import test from 'node:test';
import assert from 'node:assert/strict';
import { createVisitors } from '../web/avatar-plaza.mjs';
import { acceptGift } from '../tiktok-gifts.mjs';

const visitor = (id, room = '1001') => ({ senderId: String(id), room, name: 'Nora' });

test('gestures require an existing visitor, independent events and the current room', () => {
  const plaza = createVisitors();
  plaza.visit(visitor(1), 0);
  plaza.visit(visitor(2), 0);
  const first = plaza.people.get('1');
  const event = { ...visitor(1), kind: 'share', eventId: '12' };
  plaza.gesture(event, 1);
  plaza.gesture(event, 2);
  plaza.gesture({ ...event, room: 'elsewhere', eventId: '13' }, 3);
  plaza.gesture({ ...event, eventId: '13' }, 4);
  assert.equal(first.bannerUntil, undefined);
  plaza.gesture({ ...event, eventId: '14' }, 5);
  assert.equal(first.bannerUntil, 4005);
  assert.equal(plaza.people.get('2').bannerUntil, undefined);
  plaza.gesture({ ...event, kind: 'like' }, 10);
  plaza.gesture({ ...event, kind: 'like', eventId: '99' }, 11);
  assert.equal(first.thumbUntil, 1810);
  plaza.clear();
  plaza.gesture(event, 12);
  assert.equal(plaza.people.size, 0);
});

test('only the latest eligible bubble is visible, removable and short lived', () => {
  const plaza = createVisitors();
  plaza.visit(visitor(1), 0);
  plaza.visit(visitor(2), 0);
  const [first, second] = plaza.people.values();
  for (const text of ['https://example.com', '1234567890', 'mierda', '@spam']) plaza.bubble(visitor(1), text, 0);
  assert.equal(first.bubble, undefined);
  plaza.bubble(visitor(1), 'Una partida excelente para disfrutar con todos los amigos del canal', 1);
  assert.equal(first.bubble.lines.length, 2);
  assert.ok(first.bubble.lines.every(line => line.length <= 22));
  plaza.bubble(visitor(2), 'Hola', 2);
  assert.equal(first.bubble, undefined);
  assert.deepEqual(second.bubble.lines, ['Hola']);
  plaza.tick(5002);
  assert.equal(second.bubble, undefined);
  plaza.bubble(visitor(2), 'Hola', 5003);
  plaza.dismiss();
  assert.equal(second.bubble, undefined);
});
const rose = {
  user: { id: '9007199254740995', nickname: 'Nora' },
  giftId: '5655', gift: { id: '5655', type: 1, name: 'Rose' },
  groupId: '2001', repeatCount: 5, repeatEnd: true
};

test('only a confirmed Rosa in the active room gives the matching visitor a temporary bouquet', () => {
  const plaza = createVisitors();
  plaza.enter('1001');
  plaza.visit(visitor(1), 0);
  plaza.visit(visitor(rose.user.id), 0);
  assert.equal(acceptGift({ ...rose, repeatEnd: false }, '1001'), undefined);
  const confirmed = acceptGift(rose, '1001');
  assert.equal(acceptGift({ ...rose, msgId: '2002' }, '1001'), undefined);
  for (const gift of [
    { ...confirmed, giftId: '7', giftName: 'Rosa' },
    { ...confirmed, senderId: undefined },
    { ...confirmed, room: '1002' },
    { ...confirmed, eventId: null },
    { ...confirmed, streak: false },
    acceptGift({ ...rose, groupId: '2003', userId: '1' }, '1001'),
    acceptGift({ ...rose, groupId: '2004', common: { roomId: '1002' } }, '1001')
  ]) plaza.gift(gift, 10);
  assert.ok([...plaza.people.values()].every(person => person.bouquetUntil === undefined));
  plaza.gift(confirmed, 100);
  plaza.gift(confirmed, 200);
  assert.equal(plaza.people.get(rose.user.id).bouquetUntil, 6600);
  assert.equal(plaza.people.get('1').bouquetUntil, undefined);
  plaza.enter('1002');
  plaza.gift(confirmed, 300);
  assert.equal(plaza.people.size, 0);
});

test('Rosa admits a known sender into a free slot without displacing any visitor', () => {
  const plaza = createVisitors();
  plaza.enter('1003');
  const gift = acceptGift({ ...rose, groupId: '3001', repeatCount: undefined }, '1003');
  plaza.gift(gift, 20);
  assert.equal(plaza.people.get(rose.user.id).bouquetUntil, 6520);
  for (let i = 1; i <= 5; i++) plaza.visit(visitor(i, '1003'), 30);
  const overflow = acceptGift({ ...rose, groupId: '3002', user: { id: '6', nickname: 'Nora' } }, '1003');
  plaza.gift(overflow, 6000);
  assert.equal(plaza.people.size, 6);
  assert.ok(!plaza.people.has('6'));
  plaza.clear();
  plaza.gift(gift, 6010);
  assert.equal(plaza.people.size, 0);
});

test('visitor identity survives repeated activity and distinguishes identical nicknames', () => {
  const plaza = createVisitors();
  plaza.visit(visitor(1), 0);
  const first = plaza.people.get('1');
  plaza.visit(visitor(1), 1000);
  plaza.visit(visitor(2), 2000);
  assert.equal(plaza.people.size, 2);
  assert.equal(plaza.people.get('1'), first);
  assert.equal(first.born, 0);
  assert.equal(first.last, 1000);
  assert.notEqual(first.slot, plaza.people.get('2').slot);
  plaza.tick(90999);
  assert.equal(plaza.people.size, 2);
  plaza.tick(91000);
  assert.deepEqual([...plaza.people.keys()], ['2']);
  plaza.tick(92000);
  assert.equal(plaza.people.size, 0);
});

test('a burst protects six slots for five seconds, then replaces the least recently active', () => {
  const plaza = createVisitors();
  for (let i = 1; i <= 500; i++) plaza.visit(visitor(i), 0);
  plaza.visit(visitor(1), 4000);
  plaza.visit(visitor(501), 4999);
  assert.deepEqual([...plaza.people.keys()], ['1','2','3','4','5','6']);
  const slot = plaza.people.get('2').slot;
  plaza.visit(visitor(502), 5000);
  assert.deepEqual([...plaza.people.keys()], ['1','3','4','5','6','502']);
  assert.equal(plaza.people.get('502').slot, slot);
  assert.equal(new Set([...plaza.people.values()].map(person => person.slot)).size, 6);
});

test('same-room reconnect keeps inactivity deadlines, room change and clear empty the plaza', () => {
  const plaza = createVisitors();
  plaza.visit(visitor(1), 0);
  plaza.visit(visitor(2), 5000);
  plaza.enter('1001');
  plaza.tick(90000);
  assert.deepEqual([...plaza.people.keys()], ['2']);
  plaza.enter('1002');
  assert.equal(plaza.people.size, 0);
  plaza.visit(visitor(2, '1002'), 91000);
  assert.equal(plaza.people.get('2').born, 91000);
  plaza.clear();
  assert.equal(plaza.people.size, 0);
});

test('photos load once per visit and late bitmaps cannot attach to the same ID in another room', async () => {
  const pending = [];
  const plaza = createVisitors(url => new Promise(resolve => pending.push({ url, resolve })));
  const settled = () => new Promise(resolve => setImmediate(resolve));
  const stale = { closed: 0, close() { this.closed++; } };
  const current = { closed: 0, close() { this.closed++; } };

  plaza.visit(visitor(1), 0);
  plaza.visit({ ...visitor(1), photo: 'https://tiktokcdn.com/old' }, 10);
  plaza.visit({ ...visitor(1), photo: 'https://tiktokcdn.com/old' }, 20);
  await settled();
  assert.equal(pending.length, 1);
  plaza.enter('1002');
  plaza.visit({ ...visitor(1, '1002'), photo: 'https://tiktokcdn.com/new' }, 30);
  await settled();
  assert.deepEqual(pending.map(item => item.url), ['https://tiktokcdn.com/old', 'https://tiktokcdn.com/new']);
  pending[1].resolve(current);
  pending[0].resolve(stale);
  await settled();
  assert.equal(stale.closed, 1);
  assert.equal(plaza.people.get('1').photo, current);
  plaza.tick(90030);
  assert.equal(current.closed, 1);
});
