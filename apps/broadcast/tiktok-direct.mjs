// A single read-only connection lives as long as the authenticated HTTP response.
import { randomUUID } from 'node:crypto';
import { normalizeTikTokComment, normalizeFollow } from './web/tiktok-comment.mjs';
import { acceptGift, roomPrices, valueGift } from './tiktok-gifts.mjs';

export { channelName } from './web/tiktok-comment.mjs';

async function createClient(name) {
  const { TikTokLiveConnection } = await import('tiktok-live-connector');
  return new TikTokLiveConnection(name, {
    authenticateWs: false, processInitialData: false, enableExtendedGiftInfo: false
  });
}

function failure(error) {
  const kind = error?.constructor?.name;
  if (kind === 'UserOfflineError') return 'offline';
  if (kind === 'InvalidUniqueIdError') return 'invalid';
  if (kind === 'SignatureRateLimitError' || error?.response?.statusCode === 429 || error?.statusCode === 429) return 'limit';
  if (kind === 'SignAPIError' || kind === 'SignatureMissingTokensError') return 'provider';
  return 'network';
}

function visitorFrom(data, room) {
  const author = normalizeFollow(data, room);
  if (!author?.senderId || !/^[1-9]\d{0,79}$/.test(author.senderId)) return;
  if (data.userId != null && String(data.userId) !== author.senderId) return;
  if (data.common?.roomId != null && String(data.common.roomId) !== room) return;
  return { senderId: author.senderId, name: author.name, room, ...(author.photo && { photo: author.photo }) };
}

// One active room per Broadcast server. Reuse the watermark on a manual reconnect.
let lastRoom;
export function streamTikTok(name, response, makeClient = createClient, verifiedPrices) {
  let current, retry, deadline, room, catalogRetry;
  let session, online = false;
  close.avatarLikes = () => online ? { session: session.id, total: session.total, direct: true,
    coins: session.coins || (session.priced ? 0 : undefined) } : {};
  function addCoins({ totalCoins }) {
    if (totalCoins > 0 && Number.isSafeInteger(session.coins + totalCoins)) session.coins += totalCoins;
  }
  let attempts = 0;
  let closed = false;
  response.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
  response.once('close', close);

  function send(packet) {
    if (closed) return;
    if (!response.write(JSON.stringify(packet) + '\n')) close();
  }
  function release() {
    online = false;
    clearTimeout(deadline);
    clearTimeout(catalogRetry);
    catalogRetry = undefined;
    const client = current;
    current = undefined;
    if (client) void client.disconnect().catch(() => {});
  }
  function close(state) {
    if (closed) return;
    closed = true;
    clearTimeout(retry);
    release();
    if (!response.destroyed) response.end(state ? JSON.stringify({ state }) + '\n' : undefined);
  }
  function lost(client, reason) {
    if (closed || client !== current) return;
    if (reason !== 'network' || attempts >= 3) return close(reason);
    release();
    const seconds = 2 ** ++attempts;
    retry = setTimeout(connect, seconds * 1000);
    send({ state: 'retry', seconds });
  }
  async function connect() {
    send({ state: 'connecting', name });
    let client;
    try {
      client = await makeClient(name);
    } catch {
      return close('unavailable');
    }
    if (closed) return;
    current = client;
    let opened = false;
    let prices = verifiedPrices, loading = false, nextRefresh = 0;
    async function loadCatalog() {
      if (verifiedPrices || !client.fetchAvailableGifts || loading || client !== current) return;
      catalogRetry = undefined;
      loading = true;
      let catalog;
      try { catalog = roomPrices(await client.fetchAvailableGifts(room)); }
      catch { catalog = new Map(); }
      if (client !== current) return;
      loading = false;
      nextRefresh = Date.now() + 30000;
      if (!catalog.size) {
        send({ catalog: prices?.size || 0 });
        if (client === current) catalogRetry = setTimeout(loadCatalog, 30000);
        return;
      }
      prices = catalog;
      session.priced = true;
      send({ catalog: prices.size });
      // Late prices update only the balance. Alerts and TTS already ran.
      for (const [id, pending] of session.pending) {
        if (client !== current) return;
        const credit = valueGift(pending, prices);
        if (credit.totalCoins) {
          session.pending.delete(id);
          addCoins(credit);
          send({ credit });
        }
      }
    }
    // The library also emits error for individual undecodable frames. The
    // connection promise and disconnected event own transport recovery.
    client.on('error', () => {});
    client.on('streamEnd', () => { if (client === current) close('ended'); });
    client.on('disconnected', () => { if (opened) lost(client, 'network'); });
    function signal(kind, data) {
      if (!opened || client !== current || !data || data.isHistory) return;
      const visitor = visitorFrom(data, room);
      const id = data.common?.msgId ?? data.msgId ?? data.messageId;
      if (!visitor || (typeof id === 'number' && !Number.isSafeInteger(id)) ||
          !/^[1-9]\d{0,79}$/.test(String(id))) return;
      if (kind === 'like' && (!Number.isSafeInteger(data.count) || data.count <= 0)) return;
      send({ gesture: { kind, room, senderId: visitor.senderId, eventId: String(id) } });
    }
    client.on('share', data => signal('share', data));
    client.on('like', data => {
      if (!opened || client !== current || !data || data.isHistory) return;
      signal('like', data);
      // WebcastLikeMessage.total is a decimal string. count is a delta, not the room total.
      const raw = data.total ?? data.totalLikeCount;
      const total = typeof raw === 'string' && /^\d{1,9}$/.test(raw) ? Number(raw) : raw;
      if (!Number.isSafeInteger(total) || total < 0 || total >= 1e9 || total <= (session.total ?? -1)) return;
      session.total = total;
      attempts = 0;
      send({ likes: total });
    });
    client.on('follow', data => {
      if (!opened || client !== current) return;
      const follow = normalizeFollow(data, room);
      if (!follow) return;
      const key = follow.senderId ? 'user:' + follow.senderId : follow.id;
      if (key && session.followers.has(key)) return;
      if (key) {
        session.followers.add(key);
        if (session.followers.size > 2048) session.followers.delete(session.followers.values().next().value);
      }
      attempts = 0;
      send({ follow });
    });
    client.on('gift', data => {
      if (!opened || client !== current) return;
      const gift = acceptGift(data, room, Date.now(), prices);
      if (!gift) return;
      addCoins(gift);
      if (!gift.unitCoins && gift.eventId && gift.count && client.fetchAvailableGifts && !verifiedPrices) {
        const { eventId, giftId, count } = gift;
        session.pending.set(eventId, { room, eventId, giftId, count });
        if (session.pending.size > 4096) session.pending.delete(session.pending.keys().next().value);
        if (!loading && prices && !catalogRetry) {
          catalogRetry = setTimeout(() => {
            catalogRetry = undefined;
            void loadCatalog();
          }, Math.max(0, nextRefresh - Date.now()));
        }
      }
      attempts = 0;
      send({ gift, receivedAt: Date.now() });
    });
    client.on('member', data => {
      // MemberMessageAction.JOINED is the only membership action that signals an entry.
      if (!opened || client !== current || data?.action !== 1) return;
      const visitor = visitorFrom(data, room);
      if (!visitor) return;
      attempts = 0;
      send({ visitor });
    });
    client.on('chat', data => {
      if (!opened || client !== current) return;
      const comment = normalizeTikTokComment(data, 'direct:' + room);
      if (comment) {
        attempts = 0;
        send({ comment, visitor: visitorFrom(data, room), receivedAt: Date.now() });
      }
    });
    deadline = setTimeout(() => lost(client, 'network'), 25000);
    try {
      const result = await client.connect();
      if (current !== client) return;
      clearTimeout(deadline);
      if (!result.roomId) return lost(client, 'network');
      const nextRoom = String(result.roomId);
      if (room && room !== nextRoom) return close('changed');
      room = nextRoom;
      if (lastRoom?.room !== room) lastRoom = { room, id: randomUUID(), coins: 0, followers: new Set(), pending: new Map() };
      session = lastRoom;
      session.priced = !!prices?.size;
      online = true;
      opened = true;
      send({ state: 'connected', room });
      void loadCatalog();
      if (session.total !== undefined) send({ likes: session.total });
    } catch (error) {
      lost(client, failure(error));
    }
  }
  void connect();
  return close;
}
