export interface Profile {
  name: string; description: string; language: string; dialect: string; audience: string;
  categories: string[]; humor: string; instructions: string; exclusions: string[]; hotwords: string;
  weights: Record<string, number>; duration: number;
  captions: { color: 'white' | 'yellow'; size: number }; branding: string;
}
export interface Preset { id: string; built_in: boolean; profile: Profile }
export interface Asset {
  id: string; name: string; digest: string;
  media: { size: number; codec: string; duration: number; width: number; height: number; rotation: number; fps: number;
    audio: { index: number; codec: string; label: string }[] };
}
export type WhisperModel = 'base' | 'small';
export interface Posting { title: string; description: string }
export interface Clip extends Posting { original?: {start: number; end: number} | null; id: number; start: number; end: number; reason: string; score: number; manual?: boolean; hashtags?: string[] }
export interface TikTokDraft {
  enabled: boolean; title: string; first: number; numbered: boolean;
  edits: {id: number; enabled?: boolean | null; top?: string | null; bottom?: string | null}[];
  posting: (Posting & {id: number; exact?: boolean})[];
}
export interface Job {
  tiktok?: TikTokDraft | null;
  id: string; asset: Asset; profile: Profile; state: string; stage: string; progress: number;
  candidates: Clip[]; exports: string[]; error: string; notice: string;
  started: number | null; finished: number | null; ranking: string; transcription: string;
  track?: number | null;
  activity?: number[];
  options: { visual?: boolean; game?: string; whisper_model: WhisperModel; count?: number; duration?: number | null; profile_id?: string; focus?: string; cues?: string };
}
export interface Report { clips: { selection: Clip; path: string; subtitle: boolean }[]; settings: { subtitles: string } }

let token = '';
async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const result = await fetch('/api' + path, options);
  if (!result.ok) {
    const payload = await result.json().catch(() => ({}));
    throw new Error(payload.detail || 'Potaje Clipper could not complete the request.');
  }
  return result.json();
}

export async function session() {
  const data = await api<{ token: string; profile: string; whisper_models: WhisperModel[]; export_root?: string }>('/session');
  token = data.token;
  return { ...data, whisper_models: data.whisper_models ?? [] };
}
export const get = api;
export function send<T>(path: string, body: unknown = {}, method = 'POST') {
  return api<T>(path, { method, headers: { 'Content-Type': 'application/json', 'X-Potaje-Token': token },
    body: JSON.stringify(body) });
}

export function upload(file: File, onProgress: (value: number) => void, signal: AbortSignal) {
  return new Promise<Asset>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', '/api/import');
    request.setRequestHeader('X-Potaje-Token', token);
    request.setRequestHeader('X-Potaje-Filename', encodeURIComponent(file.name));
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.responseType = 'json';
    request.upload.onprogress = event => onProgress(event.lengthComputable ? event.loaded / event.total : 0);
    const abort = () => request.abort();
    signal.addEventListener('abort', abort, { once: true });
    request.onloadend = () => signal.removeEventListener('abort', abort);
    request.onload = () => request.status === 200 ? resolve(request.response) :
      reject(new Error(request.response?.detail || 'The recording could not be imported.'));
    request.onerror = () => reject(new Error('The local app could not complete the transfer.'));
    request.onabort = () => reject(new Error('Import cancelled.'));
    request.send(file);
  });
}

export const pending = (job?: Job) => !!job && ['queued', 'analyzing', 'exporting'].includes(job.state);
export const clock = (seconds: number) => {
  const whole = Math.max(0, Math.floor(seconds));
  const fields = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
  return fields.slice(fields[0] ? 0 : 1).map(value => String(value).padStart(2, '0')).join(':');
};



export function parseTimestamp(value: string): number {
  const parts = value.trim().replace(',', '.').split(':');
  if (parts.length > 3 || parts.some((part, i) =>
    !(i === parts.length - 1 ? /^\d+(?:\.\d+)?$/ : /^\d+$/).test(part)
    || (i > 0 && Number(part) >= 60))) {
    throw new Error('Enter a time in seconds, MM:SS or HH:MM:SS.');
  }
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}
