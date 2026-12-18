// Read rendered rows only when the operator has paired this LIVE.
const room = location.pathname;
let session, seen, queue;
chrome.runtime.onMessage.addListener((request, sender, reply) => {
  if (sender.id !== chrome.runtime.id || location.pathname !== room || !/^\/@[^/]+\/live\/?$/.test(room)) return;
  if (request === 'live-ready') return reply(true);
  if (!request?.readLive) return;
  const first = session !== request.readLive;
  if (first) {
    session = request.readLive;
    seen = new WeakMap();
    queue = [];
  }
  const rows = document.querySelectorAll('[data-e2e="chat-message"], [data-e2e="social-message"], [data-e2e="follow-message"]');
  for (const row of rows) {
    if (!row.getClientRects().length || row.closest('[aria-hidden="true"]')) continue;
    const author = row.querySelector('[data-e2e="message-owner-name"], [data-e2e="user-name"], [class*="UserName"], [class*="Nickname"]');
    const name = author?.innerText.trim().slice(0,48);
    if (!name) continue;
    const body = row.querySelector('[data-e2e="message-text"], [data-e2e="chat-message-text"], [class*="CommentText"]');
    const message = (body?.innerText ?? row.innerText.split(author.innerText).slice(1).join(author.innerText)).replace(/^[\s:：]+/,'').trim().slice(0,250);
    const follow = row.dataset.e2e === 'follow-message' || (row.dataset.e2e === 'social-message' && /^(followed the (host|creator)|sigue al (anfitrión|creador)|empezó a seguir(te| al anfitrión))[.!]?$/i.test(message));
    if (!follow && (!message || row.dataset.e2e !== 'chat-message')) continue;
    const signature = JSON.stringify([name,message,follow]);
    if (!first && seen.get(row) !== signature) queue.push({name,message,follow});
    seen.set(row,signature);
  }
  if (queue.length > 64) queue.splice(0,queue.length-64);
  reply({events:queue.splice(0,4)});
});
