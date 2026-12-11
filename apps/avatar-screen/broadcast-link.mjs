import { randomUUID } from 'node:crypto';

export function createBroadcastLink() {
  const publisherToken = randomUUID();
  const connections = new Map();
  let publisherSeen = 0;

  async function handle(request, response, path) {
    const send = (code, result) => {
      response.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(result));
    };
    for (const [id, connection] of connections) if (Date.now() - connection.created > 15000) connections.delete(id);
    const publisher = request.headers['x-avatar-publisher'] === publisherToken;
    const receiver = request.headers['x-masterrec-link'] === 'receiver' && !request.headers.origin;
    if (!publisher && !receiver) return send(403, {});
    if (request.method === 'GET' && publisher && path === '/broadcast-link/offer') {
      publisherSeen = Date.now();
      return send(200, [...connections].filter(([, entry]) => !entry.answer).map(([id, { offer }]) => ({ id, offer })));
    }
    const id = /^\/broadcast-link\/([a-f0-9-]{36})$/.exec(path)?.[1];
    const entry = id && connections.get(id);
    if (request.method === 'GET' && receiver && entry) {
      if (entry.answer) connections.delete(id);
      return send(200, { answer: entry.answer ?? null });
    }
    if (request.method !== 'POST') return send(404, {});
    if (!(publisher && entry) && !(receiver && path === '/broadcast-link/offer')) return send(404, {});
    if (receiver && (Date.now() - publisherSeen > 3500 || connections.size >= 6)) return send(503, {});
    try {
      const length = Number(request.headers['content-length']);
      if (!Number.isSafeInteger(length) || length < 1 || length > 20000) { request.resume(); return send(413, {}); }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const description = JSON.parse(Buffer.concat(chunks));
      if (description?.type !== (publisher ? 'answer' : 'offer') || typeof description?.sdp !== 'string') return send(400, {});
      if (publisher) {
        if (!entry.answer) entry.answer = description;
        return send(200, {});
      }
      const key = randomUUID();
      connections.set(key, { created: Date.now(), offer: description });
      return send(201, { id: key });
    } catch { return send(400, {}); }
  }
  return { publisherToken, handle };
}
