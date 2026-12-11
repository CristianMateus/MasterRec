export async function connectAvatar(request) {
  const peer = new RTCPeerConnection({ iceServers: [] });
  const stream = new MediaStream();
  peer.addEventListener('track', ({ track }) => { if (track.kind === 'video') stream.addTrack(track); });
  peer.addTransceiver('video', { direction: 'recvonly' });
  try {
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
    return { stream, peer };
  } catch (error) {
    peer.close();
    throw error;
  }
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
