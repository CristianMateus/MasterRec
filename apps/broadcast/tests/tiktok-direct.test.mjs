import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { channelName, streamTikTok } from '../tiktok-direct.mjs';
import { acceptGift } from '../tiktok-gifts.mjs';

test('accepts handles and canonical LIVE links only', () => {
  assert.equal(channelName('@Whoisss_Ander'), 'whoisss_ander');
  assert.equal(channelName('https://www.tiktok.com/@nora/live?share=1'), 'nora');
  assert.equal(channelName('https://www.tiktok.com.invalid/@nora/live'), undefined);
});

class Response extends EventEmitter {
  packets = [];
  writeHead(status) { assert.equal(status, 200); }
  write(value) { this.packets.push(JSON.parse(value)); return true; }
  end(value) { if (value) this.write(value); this.emit('close'); }
}

const rose = { user: { id: '998', nickname: 'Luna', avatarThumb: { urlList: ['https://example.invalid/p.jpg'] } },
  gift: { type: 1, name: 'Rosa' }, giftId: '7', common: { msgId: 9007199254740995n },
  groupId: '82', repeatCount: 12, repeatEnd: 1 };

test('direct gestures never attribute room totals, historical events or conflicting IDs', async () => {
  const response = new Response();
  const client = new EventEmitter();
  client.connect = async () => ({ roomId: '557' });
  client.disconnect = async () => {};
  const close = streamTikTok('local', response, async () => client);
  await new Promise(resolve => setImmediate(resolve));
  try {
    const data = { user: rose.user, common: { msgId: '11', roomId: '557' } };
    client.emit('like', { ...data, total: '1000' });
    client.emit('like', { ...data, count: 2, userId: '123' });
    client.emit('share', { ...data, isHistory: true });
    client.emit('share', { ...data, common: { msgId: '9', roomId: '555' } });
    client.emit('share', { user: rose.user });
    client.emit('like', { ...data, count: 2 });
    client.emit('share', { ...data, common: { msgId: '12' } });
    assert.deepEqual(response.packets.filter(p => p.gesture).map(p => p.gesture), [
      { kind: 'like', room: '557', senderId: '998', eventId: '11' },
      { kind: 'share', room: '557', senderId: '998', eventId: '12' }
    ]);
    assert.equal(close.avatarLikes().total, 1000);
  } finally { close(); }
});

test('only exact room totals drive the avatar, follows keep identity and ignore replays', async () => {
  const response = new Response();
  const client = new EventEmitter();
  client.connect = async () => ({ roomId: 'social' });
  client.disconnect = async () => {};
  const close = streamTikTok('local', response, async () => client);
  await new Promise(resolve => setImmediate(resolve));
  client.emit('like', { total: '5000', isHistory: true });
  client.emit('like', { count: 500 });
  client.emit('like', { total: '1.2K' });
  assert.equal(close.avatarLikes().total, undefined);
  for (const total of ['125', '125', 124, '200']) client.emit('like', { total, count: 2 });
  assert.equal(close.avatarLikes().total, 200);
  assert.deepEqual(response.packets.filter(p => p.likes).map(p => p.likes), [125, 200]);
  client.emit('follow', { ...rose, isHistory: true });
  client.emit('follow', rose);
  client.emit('follow', { ...rose, msgId: '42' });
  const follows = response.packets.filter(p => p.follow);
  assert.equal(follows.length, 1);
  assert.equal(follows[0].follow.name, 'Luna');
  assert.equal(follows[0].follow.photo, 'https://example.invalid/p.jpg');
  close();
  client.emit('like', { total: '300' });
  assert.deepEqual(close.avatarLikes(), {});
});

test('one completed streak per room across reconnects, no stale clients or history', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const clients = [];
  const response = new Response();
  const close = streamTikTok('local', response, async () => {
    const client = new EventEmitter();
    clients.push(client);
    client.connect = async () => ({ roomId: clients.length < 3 ? '101' : '102' });
    client.disconnect = async () => {};
    return client;
  }, new Map([['7', { unitCoins: 5, source: 'synthetic' }]]));
  const settle = () => new Promise(resolve => setImmediate(resolve));
  await settle();
  clients[0].emit('gift', { ...rose, isHistory: true });
  clients[0].emit('gift', { ...rose, repeatEnd: 0, repeatCount: 3 });
  assert.equal(response.packets.length, 2);
  clients[0].emit('gift', rose);
  clients[0].emit('disconnected');
  t.mock.timers.tick(2000);
  await settle();
  clients[0].emit('gift', { ...rose, groupId: '99', msgId: '88' });
  clients[0].emit('member', { user: rose.user, action: 1 });
  assert.ok(!response.packets.some(packet => packet.visitor));
  clients[1].emit('gift', rose);
  clients[1].emit('gift', { ...rose, msgId: '89' });
  const gifts = response.packets.filter(p => p.gift);
  assert.deepEqual(gifts.map(p => p.gift), [{ room: '101', senderId: '998', name: 'Luna',
    photo: 'https://example.invalid/p.jpg', type: 'tiktok', id: '9007199254740995',
    giftId: '7', giftName: 'Rosa', count: 12, streak: true, groupId: '82',
    diamondCount: null, unitCoins: 5, totalCoins: 60, coinSource: 'synthetic',
    eventId: JSON.stringify(['101', 'group', '998', '7', '82']) }]);
  clients[1].emit('disconnected');
  t.mock.timers.tick(4000);
  await settle();
  assert.equal(response.packets.at(-1).state, 'changed');
  assert.ok(acceptGift(rose, '102'));
  close();
});

test('room catalog prices closed streaks and retries without replaying alerts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const response = new Response(), client = new EventEmitter();
  const settle = () => new Promise(resolve => setImmediate(resolve));
  client.connect = async () => ({ roomId:'catalog' });
  client.disconnect = async () => {};
  const rooms = [];
  client.fetchAvailableGifts = async room => {
    rooms.push(room);
    if (rooms.length === 1) throw Error('offline');
    return [{ id:7, diamond_count:'1' }, { id:'8', diamondCount:5 },
      { id:9, diamond_count:10 }, { id:9, diamond_count:11 }, { id:10, diamond_count:-1 }];
  };
  const close = streamTikTok('local',response,async () => client);
  await settle();
  assert.equal(response.packets.at(-1).catalog,0);
  client.emit('gift',rose);
  client.emit('gift',rose);
  assert.equal(response.packets.at(-1).gift.totalCoins,null);
  t.mock.timers.tick(30000);
  await settle();
  assert.deepEqual(rooms,['catalog','catalog']);
  assert.equal(response.packets.at(-2).catalog,2);
  assert.equal(response.packets.at(-1).credit.totalCoins,12);
  assert.equal(close.avatarLikes().coins,12);
  assert.equal(response.packets.filter(p => p.gift).length,1);
  client.emit('gift',{ ...rose, giftId:'8', msgId:'44', groupId:'45', gift:{type:1,diamondCount:999} });
  assert.equal(response.packets.at(-1).gift.totalCoins,60);
  assert.equal(close.avatarLikes().coins,72);
  close();
});

test('manual reconnect keeps accepted gifts and does not assign coins from diamonds', async () => {
  const packets = [];
  for (const msgId of ['1', '2']) {
    const response = new Response();
    const client = new EventEmitter();
    client.connect = async () => ({ roomId: 'manual-gift' });
    client.disconnect = async () => {};
    const close = streamTikTok('local', response, async () => client);
    await new Promise(resolve => setImmediate(resolve));
    client.emit('gift', { ...rose, msgId, gift: { ...rose.gift, diamondCount: 9 } });
    packets.push(...response.packets.filter(packet => packet.gift));
    close();
  }
  assert.equal(packets.length, 1);
  assert.equal(packets[0].gift.diamondCount, 9);
  assert.equal(packets[0].gift.totalCoins, null);
});

test('individual gifts use message identity, weak identities have a short window', () => {
  const data = { ...rose, gift: { type: 0 }, repeatEnd: 0, repeatCount: 1 };
  assert.equal(acceptGift(data, 'individual').giftName, 'Regalo');
  assert.equal(acceptGift(data, 'individual'), undefined);
  assert.ok(acceptGift({ ...data, msgId: '2' }, 'individual'));
  const anonymous = { ...data, common: undefined };
  assert.ok(acceptGift(anonymous, 'weak', 0));
  assert.equal(acceptGift(anonymous, 'weak', 4000), undefined);
  assert.ok(acceptGift(anonymous, 'weak', 5001));
  assert.equal(acceptGift({ ...data, repeatCount: -1 }, 'other'), undefined);
});

test('forwards fresh chat with precise ids and stops at the end of the LIVE', async () => {
  const response = new Response();
  const client = new EventEmitter();
  let disconnected = 0;
  client.connect = async () => ({ roomId: '42' });
  client.disconnect = async () => { disconnected++; };
  streamTikTok('nora', response, async () => client);
  await new Promise(resolve => setImmediate(resolve));
  const event = { common: { msgId: 9007199254740993n }, user: { nickname: 'Nora' }, content: 'Hola' };
  client.emit('chat', { ...event, isHistory: true });
  client.emit('chat', event);
  client.emit('streamEnd');
  client.emit('chat', event);
  assert.deepEqual(response.packets.map(packet => packet.state ?? packet.comment.id),
    ['connecting', 'connected', 'direct:42:9007199254740993', 'ended']);
  assert.equal(disconnected, 1);
});

test('forwards joined members and fresh comments with a stable visitor identity and optional photo', async () => {
  const response = new Response();
  const client = new EventEmitter();
  client.connect = async () => ({ roomId: 'visitors' });
  client.disconnect = async () => {};
  const close = streamTikTok('nora', response, async () => client);
  try {
    await new Promise(resolve => setImmediate(resolve));
    const photo = 'https://p16-sign.tiktokcdn.com/example.png';
    const user = { id: 9007199254740995n, nickname: 'Nora', avatarThumb: { urlList: [photo] } };
    client.emit('member', { user, action: 3 });
    client.emit('member', { user });
    client.emit('member', { user, action: 1, isHistory: true });
    client.emit('member', { user: { ...user, id: '0' }, action: 1 });
    client.emit('member', { user: { ...user, id: 2 ** 53 }, action: 1 });
    client.emit('chat', { user, content: 'Historial', isHistory: true });
    assert.equal(response.packets.length, 2);

    client.emit('member', { user, action: 1 });
    assert.deepEqual(response.packets.at(-1), {
      visitor: { senderId: '9007199254740995', name: 'Nora', room: 'visitors', photo }
    });
    client.emit('chat', { user, content: 'Hola', msgId: '12' });
    assert.equal(response.packets.at(-1).comment.id, 'direct:visitors:12');
    assert.deepEqual(response.packets.at(-1).visitor, response.packets.at(-2).visitor);

    client.emit('chat', { user: { nickname: 'Otro' }, content: 'Hola', msgId: '13' });
    assert.equal(response.packets.at(-1).comment.name, 'Otro');
    assert.equal(response.packets.at(-1).visitor, undefined);

    const invalidPhoto = { id: '9007199254740996', nickname: 'Nora', profilePictureUrl: 'http://p16-sign.tiktokcdn.com/example.png' };
    client.emit('member', { user: invalidPhoto, action: 1 });
    assert.deepEqual(response.packets.at(-1), {
      visitor: { senderId: '9007199254740996', name: 'Nora', room: 'visitors' }
    });
  } finally {
    close();
  }
});

test('reports an offline channel and disconnects the transport', async () => {
  const response = new Response();
  const client = new EventEmitter();
  class UserOfflineError extends Error {}
  client.connect = async () => { throw new UserOfflineError(); };
  client.disconnect = async () => {};
  streamTikTok('nora', response, async () => client);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(response.packets.map(packet => packet.state), ['connecting', 'offline']);
});
