import { normalizeGift } from './web/tiktok-comment.mjs';

// TikTok-Live-Connector, "Retrieve Available Gifts": gift/list/ cost per unit.
// This is separate from the diamondCount field on a WebcastGiftMessage.
export function roomPrices(entries) {
  const prices = new Map(), conflicts = new Set();
  if (!Array.isArray(entries)) return prices;
  for (const entry of entries) {
    const id = entry?.id;
    const cost = entry?.diamond_count ?? entry?.diamondCount;
    if (!(typeof id === 'string' ? /^[1-9]\d{0,19}$/.test(id) : Number.isSafeInteger(id) && id > 0)) continue;
    const key = String(id);
    const unitCoins = typeof cost === 'string' && /^[1-9]\d*$/.test(cost) ? Number(cost) : cost;
    if (!Number.isSafeInteger(unitCoins) || unitCoins <= 0 || conflicts.has(key)) continue;
    if (prices.has(key) && prices.get(key).unitCoins !== unitCoins) {
      conflicts.add(key);
      prices.delete(key);
    } else prices.set(key, { unitCoins, source: 'TikTok LIVE gift/list/ · diamond_count' });
  }
  return prices;
}

export function valueGift(gift, prices) {
  const price = prices?.get(gift.giftId);
  const source = typeof price?.source === 'string' && price.source.trim();
  if (source && source.length <= 100 && Number.isSafeInteger(price.unitCoins) && price.unitCoins > 0) {
    gift.coinSource = source;
    gift.unitCoins = price.unitCoins;
    const total = gift.count === null ? null : gift.count * price.unitCoins;
    if (Number.isSafeInteger(total)) gift.totalCoins = total;
  }
  return gift;
}

// Keep only keys across HTTP sessions, including a manual reconnect to the same room.
const seen = new Map();
export function acceptGift(data, room, now = Date.now(), verifiedPrices) {
  const gift = normalizeGift(data, room);
  if (!gift) return;
  const { id, senderId, name, giftId, groupId, streak, count } = gift;
  const keys = [];
  if (streak && groupId) keys.push([room, 'group', senderId || name, giftId, groupId]);
  if (id) keys.push([room, 'message', id]);
  const eventId = keys.length ? JSON.stringify(keys[0]) : null;
  const expires = keys.length ? Infinity : now + 5000;
  if (!keys.length) keys.push([room, 'recent', senderId || name, giftId, count]);
  const ids = keys.map(key => JSON.stringify(key));
  if (ids.some(key => seen.get(key) > now)) return;
  for (const key of ids) {
    seen.set(key, expires);
    if (seen.size > 4096) seen.delete(seen.keys().next().value);
  }
  return valueGift({ ...gift, eventId }, verifiedPrices);
}
