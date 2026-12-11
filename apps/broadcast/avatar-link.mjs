const ports = [4173, 4174];
const configured = Number(process.env.MASTERREC_AVATAR_LINK_PORT);
if (Number.isInteger(configured) && configured > 0 && configured < 65536) ports.unshift(configured);

async function request(port, path, body) {
  return fetch(`http://127.0.0.1:${port}/broadcast-link/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-masterrec-link': 'receiver', 'Content-Type': 'application/json' },
    body, redirect: 'error', signal: AbortSignal.timeout(1000)
  });
}

export async function offerAvatar(offer) {
  for (const port of ports) {
    try {
      const response = await request(port, 'offer', offer);
      if (response.ok) return { port, ...await response.json() };
    } catch {}
  }
  throw Object.assign(new Error('Abre Avatar Studio con la versión actual o elige su ventana manualmente.'), { status: 503 });
}

export async function getAvatarAnswer(port, id) {
  if (!ports.includes(port)) throw Object.assign(new Error('Enlace de Avatar inválido.'), { status: 404 });
  const response = await request(port, id);
  if (!response.ok) throw Object.assign(new Error('El enlace con Avatar venció.'), { status: 404 });
  return response.json();
}
