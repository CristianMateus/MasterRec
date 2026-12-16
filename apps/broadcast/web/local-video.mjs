const types = {
  mp4: 'mp4', m4v: 'mp4', mov: 'quicktime', webm: 'webm', mkv: 'x-matroska',
  avi: 'x-msvideo', wmv: 'x-ms-wmv', mpg: 'mpeg', mpeg: 'mpeg', mts: 'mp2t', m2ts: 'mp2t', flv: 'x-flv'
};
export const videoExtensions = Object.keys(types).map(ext => '.' + ext).join(',');

export function normalizeVideo(file) {
  const ext = file.name?.split('.').pop().toLowerCase();
  if (!Object.hasOwn(types, ext) || file.type.startsWith('video/')) return file;
  return new File([file], file.name, { type: 'video/' + types[ext], lastModified: file.lastModified });
}

async function decodes(file) {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  const url = URL.createObjectURL(file);
  let timer;
  try {
    return await new Promise(resolve => {
      timer = setTimeout(() => resolve(false), 12000);
      video.onloadeddata = () => resolve(video.videoWidth > 0);
      video.onerror = () => resolve(false);
      video.src = url;
    });
  } finally {
    clearTimeout(timer);
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function prepareImport(input, request, status) {
  const file = normalizeVideo(input);
  if (!file.type.startsWith('video/') || await decodes(file)) return file;
  status('Creando una copia MP4 compatible en este equipo…');
  const blob = await request('video-compatible', 'POST', file);
  const copy = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.mp4', { type: 'video/mp4' });
  if (!await decodes(copy)) throw Error('El navegador no puede reproducir la copia MP4.');
  return copy;
}
