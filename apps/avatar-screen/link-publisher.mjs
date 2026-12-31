export function publishAvatar(canvasForBroadcast, controls, onStatus) {
  const token = document.querySelector('meta[name="avatar-publisher"]')?.content;
  const peers = new Map();
  let polling = false;
  if (!token || !window.RTCPeerConnection) {
    onStatus?.('unavailable');
    return { active: () => false, musicPlaying: () => false };
  }
  const headers = { 'x-avatar-publisher': token, 'Content-Type': 'application/json' };
  let localState = 'checking';
  let previousStatus;

  function reportStatus() {
    const connections = [...peers.values()].map(({ peer }) => peer.connectionState);
    const status = connections.includes('connected') ? 'connected'
      : connections.length ? 'connecting' : localState;
    if (previousStatus === status) return;
    previousStatus = status;
    onStatus?.(status);
  }

  function notify(item) {
    const channel = item.channel;
    if (!item.ready || channel?.readyState !== 'open' || item.peer.connectionState !== 'connected') return;
    try {
      const data = JSON.stringify(controls.state(item.withBackgrounds));
      channel.send(data.length <= 16000 ? data : JSON.stringify(controls.state(false)));
    }
    catch { channel.close(); }
  }

  function close(id) {
    const item = peers.get(id);
    if (!item) return;
    peers.delete(id);
    item.channel?.close();
    item.stream?.getTracks().forEach(track => track.stop());
    item.peer.close();
    reportStatus();
  }

  async function accept({ id, offer }) {
    if (peers.has(id) || peers.size >= 6) return;
    const peer = new RTCPeerConnection({ iceServers: [] });
    const item = { peer };
    peers.set(id, item);
    reportStatus();
    peer.addEventListener('datachannel', ({ channel }) => {
      if (!controls || channel.label !== 'avatar-controls-v1' || item.channel || !peers.has(id)) {
        channel.close();
        return;
      }
      item.channel = channel;
      channel.onmessage = ({ data }) => {
        if (peers.get(id) !== item || typeof data !== 'string' || data.length > 64) return;
        if (data === 'state') {
          item.ready = true;
          notify(item);
        } else if (item.ready && peer.connectionState === 'connected') {
          if (data === 'backgrounds') { item.withBackgrounds = true; notify(item); }
          else if (data === 'music:1' || data === 'music:0') item.music = data === 'music:1';
          else controls.run(data);
        }
      };
    });
    const timeout = setTimeout(() => { if (peer.connectionState !== 'connected') close(id); }, 10000);
    peer.addEventListener('connectionstatechange', () => {
      if (peer.connectionState === 'connected') {
        clearTimeout(timeout);
        notify(item);
      }
      if (['failed', 'closed'].includes(peer.connectionState)) close(id);
      if (peer.connectionState === 'disconnected') setTimeout(() => {
        if (peer.connectionState === 'disconnected') close(id);
      }, 4500);
      reportStatus();
    });
    try {
      await peer.setRemoteDescription(offer);
      // Studio already paces this canvas at 30 Hz, including 60 Hz Capture.
      // Sampling it with a second timer can miss adjacent late/on-time draws.
      item.stream = canvasForBroadcast().captureStream();
      for (const track of item.stream.getVideoTracks()) peer.addTrack(track, item.stream);
      await peer.setLocalDescription(await peer.createAnswer());
      await waitForIce(peer);
      const result = await fetch(`/broadcast-link/${id}`, { method: 'POST', headers, body: JSON.stringify(peer.localDescription), signal: AbortSignal.timeout(1500) });
      if (!result.ok) close(id);
    } catch { close(id); }
  }

  async function poll() {
    if (polling || peers.size >= 6) return;
    polling = true;
    try {
      const response = await fetch('/broadcast-link/offer', { headers, signal: AbortSignal.timeout(1500) });
      if (!response.ok) throw new Error();
      const offers = await response.json();
      localState = 'ready';
      for (const offer of offers) void accept(offer);
    } catch {
      localState = 'offline';
    } finally {
      polling = false;
      reportStatus();
    }
  }

  const timer = setInterval(poll, 450);
  void poll();
  window.addEventListener('pagehide', () => {
    clearInterval(timer);
    for (const id of peers.keys()) close(id);
  });
  function musicPlaying() {
    for (const item of peers.values()) {
      if (item.music && item.peer.connectionState === 'connected' && item.channel?.readyState === 'open') return true;
    }
    return false;
  }
  return { active: () => peers.size > 0, musicPlaying, refresh() { peers.forEach(notify); } };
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
