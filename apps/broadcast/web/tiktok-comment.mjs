export function channelName(value) {
  if (typeof value !== 'string') return;
  const match = /^(?:https:\/\/(?:www\.)?tiktok\.com\/@([a-z0-9_.]+)\/live\/?(?:[?#].*)?|@?([a-z0-9_.]+))$/i.exec(value.trim());
  const name = match?.[1] ?? match?.[2];
  if (name && name.length <= 24 && !name.endsWith('.') && !name.includes('..')) return name.toLowerCase();
}

const clean = value => typeof value === 'string' ? value.trim() : '';
function sender(data) {
  if (!data || data.isHistory === true) return;
  const name = clean(data.nickname) || clean(data.user?.nickname) ||
    clean(data.uniqueId) || clean(data.user?.uniqueId) || clean(data.user?.displayId);
  if (!name) return;
  const rawId = data.msgId ?? data.common?.msgId ?? data.messageId;
  let id = clean(rawId).slice(0, 80);
  if ((Number.isSafeInteger(rawId) || typeof rawId === 'bigint') && rawId > 0) id = String(rawId);
  const photo = [data.user?.avatarThumb?.urlList?.[0], data.user?.avatarMedium?.urlList?.[0],
    data.profilePictureUrl, data.user?.profilePictureUrl].find(value =>
    typeof value === 'string' && value.startsWith('https://') && value.length <= 4096);
  return { name: name.slice(0, 48), ...(photo && { photo }), id: id && id !== '0' ? id : undefined };
}

export function normalizeTikTokComment(data, namespace) {
  const author = sender(data);
  if (!author) return;
  const message = clean(data.comment) || clean(data.content);
  if (message) return { ...author, message: message.slice(0, 250), id: author.id && namespace + ':' + author.id };
}

export function normalizeFollow(data, room) {
  const author = sender(data);
  if (!author || !room) return;
  return { ...author, room, follow: true, id: author.id && 'direct:' + room + ':' + author.id,
    senderId: identifier(data.user?.id ?? data.userId) };
}

function identifier(value) {
  const id = typeof value === 'bigint' || Number.isSafeInteger(value) ? String(value) : clean(value);
  if (id && id !== '0' && id.length <= 80) return id;
}

// WebcastGiftMessage (proto v3). A type 1 update is cumulative, never additive.
export function normalizeGift(data, room) {
  const author = sender(data);
  if (!author || !room) return;
  const embeddedId = identifier(data.gift?.id);
  const giftId = identifier(data.giftId) ?? embeddedId;
  if (embeddedId && embeddedId !== giftId) return;
  const type = data.gift?.type ?? data.giftType ?? data.giftDetails?.giftType;
  const streak = type === 1 || type === '1' || data.gift?.combo === true;
  if (!giftId || (streak && ![1, '1', true].includes(data.repeatEnd))) return;
  const count = data.repeatCount ?? null;
  if (count !== null && (!Number.isSafeInteger(count) || count < 1)) return;
  const diamonds = data.gift?.diamondCount;
  const giftName = clean(data.gift?.name) || clean(data.giftName) || clean(data.giftDetails?.giftName);
  const embeddedSender = data.user?.id;
  const senderId = identifier(embeddedSender ?? data.userId);
  const senderAmbiguous = embeddedSender != null && data.userId != null &&
    senderId !== identifier(data.userId);
  const embeddedRoom = identifier(data.common?.roomId);
  const attributionAmbiguous = senderAmbiguous || (embeddedRoom && embeddedRoom !== room);
  return { ...author, type: 'tiktok', room, senderId, ...(attributionAmbiguous ? { attributionAmbiguous: true } : {}),
    giftId, giftName: giftName.slice(0, 40) || 'Regalo', count, streak, groupId: identifier(data.groupId),
    diamondCount: Number.isSafeInteger(diamonds) && diamonds > 0 ? diamonds : null,
    unitCoins: null, totalCoins: null, coinSource: null };
}
