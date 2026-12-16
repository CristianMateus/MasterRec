export async function connectAvatar(request) {
  const peer = new RTCPeerConnection({ iceServers: [] });
  const stream = new MediaStream();
  peer.addEventListener('track', ({ track }) => { if (track.kind === 'video') stream.addTrack(track); });
  peer.addTransceiver('video', { direction: 'recvonly' });
  try {
    const channel = peer.createDataChannel('avatar-controls-v1', { maxPacketLifeTime: 500 });
    await peer.setLocalDescription(await peer.createOffer());
    await waitForIce(peer);
    const { port, id } = await request('avatar-link/offer', 'POST', peer.localDescription);
    const start = performance.now();
    for (let answer; !answer;) {
      if (performance.now() - start > 7000) throw new Error('Avatar Studio no respondió a tiempo.');
      ({ answer } = await request(`avatar-link/${port}/${id}`));
      if (answer) await peer.setRemoteDescription(answer);
      else await new Promise(resolve => setTimeout(resolve, 220));
    }
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No llegó video de Avatar Studio.')), 4500);
      const check = () => {
        if (!stream.getVideoTracks().length || peer.connectionState !== 'connected') return;
        clearTimeout(timer);
        resolve();
      };
      stream.addEventListener('addtrack', check);
      peer.addEventListener('connectionstatechange', check);
      check();
    });
    return { stream, peer, channel };
  } catch (error) {
    peer.close();
    throw error;
  }
}

export function createAvatarControls() {
  const panel = document.querySelector('#avatar-controls');
  const status = panel.querySelector('#avatar-status');
  const center = panel.querySelector('#avatar-center');
  const stop = panel.querySelector('#avatar-stop');
  const labels = new Map([['zoom', 'Zoom'], ['celebrate', 'Celebrar'], ['angry', 'Enojo'],
    ['crash', 'Choque'], ['burst', 'Ráfaga'], ['popcorn', 'Palomitas'], ['gaming', 'Jugar PS5'],
    ['damn', 'DAMN.'], ['laptop', 'Laptop']]);
  const buttons = new Map();
  const links = new Map();
  let active;
  let hasAvatar = false;

  function render() {
    active = [...links.values()].find(link => link.state);
    const state = active?.state;
    panel.dataset.ready = String(!!state);
    status.textContent = !state ? (links.size ? 'Video conectado. Esperando controles compatibles de Avatar Studio.' :
      hasAvatar ? 'Abre Avatar Studio y conecta la fuente directamente.' : 'Añade Avatar Capture en Fuentes para conectar.') :
      state.kind ? labels.get(state.kind) + (state.continuous ? ' · En bucle' : ' · Una vez') :
      'Conectado · Pulsa una reacción o ∞ para repetir.';
    center.disabled = !state?.center;
    stop.disabled = !state?.kind;
    for (const [command, button] of buttons) {
      const supported = !Array.isArray(state?.kinds) || state.kinds.includes(command.split(':')[1]);
      button.parentElement.hidden = !supported;
      button.disabled = !state || !supported;
      button.setAttribute('aria-pressed', String(command === (state?.continuous ? 'loop:' : 'once:') + state?.kind));
    }
  }

  function send(link, command) {
    if (!link || link.peer.connectionState !== 'connected' || link.channel.readyState !== 'open') return;
    try { link.channel.send(command); }
    catch { link.channel.close(); }
  }
  center.onclick = () => send(active, 'center');
  stop.onclick = () => send(active, 'stop');
  for (const [kind, label] of labels) {
    const group = document.createElement('div');
    for (const mode of ['once', 'loop']) {
      const button = document.createElement('button');
      const command = mode + ':' + kind;
      button.type = 'button';
      button.textContent = mode === 'once' ? label : '∞';
      button.title = label + (mode === 'once' ? ' una vez' : ' en bucle');
      button.setAttribute('aria-label', button.title);
      button.onclick = () => send(active, command);
      buttons.set(command, button);
      group.append(button);
    }
    panel.querySelector('#avatar-effects').append(group);
  }
  render();
  return {
    update(present) {
      if (present === hasAvatar) return;
      hasAvatar = present;
      render();
    },
    detach(source) {
      if (links.delete(source)) render();
    },
    attach(source, link) {
      links.set(source, link);
      const { channel, peer } = link;
      function sync() {
        if (links.get(source) !== link) return;
        link.state = null;
        render();
        send(link, 'state');
      }
      channel.onopen = channel.onclose = sync;
      peer.addEventListener('connectionstatechange', sync);
      channel.onmessage = ({ data }) => {
        if (links.get(source) !== link || peer.connectionState !== 'connected' ||
            channel.readyState !== 'open' || typeof data !== 'string' || data.length > 256) return;
        let state;
        try { state = JSON.parse(data); } catch { return; }
        if (typeof state?.center !== 'boolean' || typeof state.continuous !== 'boolean' ||
            (state.kind !== null && !labels.has(state.kind))) return;
        link.state = state;
        render();
      };
      sync();
    }
  };
}

function waitForIce(peer) {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const ready = () => {
      clearTimeout(timer);
      peer.removeEventListener('icegatheringstatechange', change);
      resolve();
    };
    const change = () => { if (peer.iceGatheringState === 'complete') ready(); };
    const timer = setTimeout(ready, 1800);
    peer.addEventListener('icegatheringstatechange', change);
  });
}
