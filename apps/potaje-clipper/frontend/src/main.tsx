import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import type { Asset, Clip, Job, Posting, Preset, Report, WhisperModel } from './api';
import { TrimEditor, stamp } from './TrimEditor';
import { clock, get, parseTimestamp, pending, send, session, upload } from './api';
import { deliver, Destinations, emptyPlan, fileStem, SaveAgain } from './Destinations';
import type { Plan } from './Destinations';
import { ClipTexts, SeriesEditor, captionsFor, initialSeries, labelsFor, restoreDraft } from './Series';
import { Studio } from './Studio';
import styles from './app.module.css';

function Preview({ asset, clip, video, requested }: {
  asset?: Asset; clip?: Clip; video: RefObject<HTMLVideoElement | null>; requested: RefObject<Clip | undefined>;
}) {
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const player = video.current;
    if (!player || !asset || failed) return;
    let active = true;
    setBlocked(false);
    function position() {
      if (!player || !clip || !active) return;
      player.currentTime = clip.start;
      if (requested.current === clip) {
        requested.current = undefined;
        void player.play().catch(error => {
          if (active && error.name !== 'AbortError') {
            setLoading(false); setBlocked(true);
          }
        });
      }
    }
    if (player.readyState >= 1) position();
    else player.addEventListener('loadedmetadata', position, { once: true });
    return () => {
      active = false;
      player.removeEventListener('loadedmetadata', position);
    };
  }, [asset, clip, video, requested, failed, attempt]);
  if (!asset) return <div className={styles.emptyVideo}><span className={styles.play} aria-hidden="true">▶</span>
    <p>La vista previa aparecerá aquí.</p></div>;
  if (failed) return <div className={styles.emptyVideo}><p>No se pudo cargar la grabación. Comprueba que la unidad esté disponible y que el navegador admita el formato.</p>
    <button type="button" onClick={() => {
      requested.current = clip; setLoading(true); setFailed(false); setAttempt(value => value + 1);
    }}>Reintentar</button></div>;
  return <>
    <video ref={video} aria-label="Recording preview" controls playsInline preload="metadata"
      src={'/api/media/' + asset.id} onError={() => setFailed(true)}
      onLoadStart={() => setLoading(true)} onWaiting={() => setLoading(true)}
      onSeeking={() => setLoading(true)} onSeeked={() => setLoading(false)}
      onLoadedData={() => setLoading(false)} onCanPlay={() => setLoading(false)}
      onPlaying={() => { setLoading(false); setBlocked(false); }}
      onTimeUpdate={() => {
        if (video.current && clip && video.current.currentTime >= clip.end) video.current.pause();
      }} />
    {(loading || blocked) && <span className={styles.loading} role="status">{blocked ?
      'Pulsa reproducir para continuar' : clip ? 'Cargando clip en ' + clock(clip.start) + '…' : 'Cargando grabación…'}</span>}
  </>;
}

type IndexStatus = {state: 'idle' | 'preparing' | 'ready'; error?: string};

function QuickPreview({asset, disabled, refresh}: {asset: Asset; disabled: boolean; refresh: () => void}) {
  const [status, setStatus] = useState<IndexStatus>();
  const [problem, setProblem] = useState('');
  const [waiting, setWaiting] = useState(false);
  const path = '/media/' + asset.id + '/index';
  const preparing = status?.state === 'preparing';
  const done = useRef(refresh);
  done.current = refresh;
  useEffect(() => {
    let active = true;
    let timer = 0;
    async function poll() {
      try {
        const result = await get<IndexStatus>(path);
        if (!active || !result) return;
        setStatus(result);
        if (result.state === 'ready' && preparing) done.current();
        if (result.state === 'preparing' && preparing) timer = window.setTimeout(poll, 1200);
      } catch {
        if (active && preparing) timer = window.setTimeout(poll, 2500);
      }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [path, preparing]);
  async function toggle() {
    setWaiting(true); setProblem('');
    try {
      if (preparing) await send(path + '/cancel');
      else {
        const result = await send<IndexStatus>(path);
        setStatus(result);
        if (result.state === 'ready') done.current();
      }
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'No se pudo preparar la vista previa.');
    } finally { setWaiting(false); }
  }
  if (!status) return null;
  if (status.state === 'ready') return <p className={styles.quick} role="status">Vista rápida disponible · índice local</p>;
  return <div className={styles.quick}>
    <button disabled={waiting || disabled} type="button" onClick={() => void toggle()}>
      {preparing ? 'Cancelar preparación' : 'Preparar vista rápida'}</button>
    <p role="status">{problem || status.error || (preparing ?
      'Preparando el índice local. Puedes seguir revisando los clips.' :
      'Para abrir más rápido esta grabación en futuras sesiones. Crea una copia local de unos ' +
      (asset.media.size / 1e9).toFixed(2) + ' GB sin recodificar.')}</p>
  </div>;
}

function Activity({ job, clip, video, seek }: { job: Job; clip?: Clip; video: RefObject<HTMLVideoElement | null>; seek: (time: number) => void }) {
  const scores = job.activity ?? [];
  const duration = job.asset.media.duration;
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const player = video.current;
    if (!player) return;
    function sync() {
      if (slider.current && player) slider.current.value = String(player.currentTime);
    }
    sync();
    player.addEventListener('timeupdate', sync);
    return () => player.removeEventListener('timeupdate', sync);
  }, [job.id, scores.length, video]);
  if (!scores.length) return null;
  return <div className={styles.activity}>
    <div className={styles.selection}><strong>Screen activity</strong>
      <span>{job.options?.game || 'Any game'} · {clock(duration)}</span></div>
    <svg viewBox={'0 0 ' + scores.length * 5 + ' 100'} preserveAspectRatio="none" aria-hidden="true">
      {scores.map((value, i) => {
        const height = Math.max(4, value);
        const active = clip && i * duration / scores.length < clip.end && (i + 1) * duration / scores.length > clip.start;
        return <rect key={i} x={i * 5} y={100 - height} width={4} height={height}
          fill={active ? 'var(--lime)' : value >= 20 ? '#7fc9be' : '#515862'} />;
      })}
    </svg>
    <input type="range" aria-label="Seek across screen activity" min={0} max={duration} step="any"
      ref={slider} defaultValue={0}
      onChange={event => seek(Number(event.currentTarget.value))} />
    <p>Drag to explore peaks in the full recording.</p>
  </div>;
}

function CopyButton({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState('');
  return <span className={styles.copyAction}>
    <button type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(value);
        setStatus('Copied');
      } catch {
        setStatus('Select and copy the text manually.');
      }
    }}>{label}</button>
    <span role="status">{status}</span>
  </span>;
}

function Exports({ job, batch, folder }: { job: Job; batch: string; folder: string }) {
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    get<Report>('/jobs/' + job.id + '/exports/' + batch).then(value => {
      if (alive) setReport(value);
    }).catch(() => { if (alive) setError('Could not read the export report.'); });
    return () => { alive = false; };
  }, [job.id, batch]);
  const base = '/api/jobs/' + job.id + '/exports/' + batch;
  return <details className={styles.batch} open>
    <summary>Export folder <code>{folder}{folder.includes('\\') ? '\\' : '/'}{batch}</code></summary>
    {error && <p role="alert">{error}</p>}
    <div className={styles.output}>
      {report && <a className={styles.batchDownload} href={base + '/mp4.zip'} download>Download all MP4s</a>}
      <a href={base} download="report.json">Download report</a>
    </div>
    {report && <SaveAgain report={report} base={base} />}
    {report?.clips.map(({ selection, subtitle }, index) => <div className={styles.exportedClip} key={selection.id}>
      <strong>{selection.title}</strong>
      {selection.description && <p>{selection.description}</p>}
      <div className={styles.output}>
        <a href={base + '/' + (index + 1) + '/clip.mp4'} target="_blank" rel="noreferrer">Play</a>
        <a href={base + '/' + (index + 1) + '/clip.mp4'} download>MP4</a>
        {subtitle && <a href={base + '/' + (index + 1) + '/clip.srt'} download>SRT</a>}
        <CopyButton label="Copy title" value={selection.title} />
        {selection.description && <CopyButton label="Copy description" value={selection.description} />}
      </div>
    </div>)}
  </details>;
}

function App() {
  const [page, setPage] = useState<'workbench' | 'studio'>('workbench');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [profile, setProfile] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [job, setJob] = useState<Job>();
  const [asset, setAsset] = useState<Asset>();
  const [previewRevision, setPreviewRevision] = useState(0);
  const surface = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<Clip>();
  useLayoutEffect(() => {
    const panel = surface.current;
    if (!panel) return;
    if (panel.open) panel.close();
    if (editing) panel.showModal();
    else panel.open = true;
  }, [editing, page]);
  const [clip, setClip] = useState<Clip>();
  const [selected, setSelected] = useState<number[]>([]);
  const [track, setTrack] = useState('');
  const [duration, setDuration] = useState('');
  const [count, setCount] = useState(5);
  const [fps, setFps] = useState(30);
  const [subtitles, setSubtitles] = useState('social');
  const [semantic, setSemantic] = useState(false);
  const [game, setGame] = useState('');
  const [visual, setVisual] = useState(true);
  const [vertical, setVertical] = useState(false);
  const [focus, setFocus] = useState('auto');
  const [cues, setCues] = useState('');
  const review = Boolean(job?.candidates.length);
  const [settings, setSettings] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const [models, setModels] = useState<WhisperModel[]>([]);
  const [exportRoot, setExportRoot] = useState('workspace/exports');
  const [whisperModel, setWhisperModel] = useState<WhisperModel>('base');
  const [savedText, setSavedText] = useState('');
  const [series, setSeries] = useState(initialSeries);
  const [plan, setPlan] = useState<Plan>(emptyPlan);
  const [delivery, setDelivery] = useState('');
  const pendingCopy = useRef<{job: string; before: number; plan: Plan} | null>(null);
  const [posting, setPosting] = useState<Record<number, Posting>>({});
  const [busy, setBusy] = useState(false);
  const [transferring, setTransferring] = useState<number>();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now() / 1000);
  const picker = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const requested = useRef<Clip | undefined>(undefined);
  const [moment, setMoment] = useState('');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const transfer = useRef<AbortController | null>(null);
  const running = pending(job);
  const picks = job?.candidates.filter(item => selected.includes(item.id)) ?? [];
  const overlays = captionsFor(picks, posting, series);
  const visibleText = clip && (series.edits[clip.id]?.enabled ?? series.enabled)
    ? labelsFor(clip, Math.max(0, picks.findIndex(row => row.id === clip.id)), posting, series) : undefined;
  function previewLabels(item: Clip) {
    const player = video.current;
    if (player?.readyState) { player.pause(); player.currentTime = item.start; }
    requested.current = undefined;
    setVertical(true); setClip(item);
    player?.scrollIntoView?.({block: 'nearest'});
  }
  async function saveDraft() {
    if (!job || running || busy) return false;
    setSavedText(''); setError('');
    if (series.numbered && !/^[1-9][0-9]{0,5}$/.test(series.first)) {
      fail(new Error('Revisa el primer número de la serie.')); return false;
    }
    const texts = Object.entries(posting).map(([id, value]) => ({
      id: Number(id), title: value.title.trim(), description: value.description.trim(), exact: true,
    }));
    if (texts.some(row => !row.title || !row.description)) {
      fail(new Error('Completa el título y la descripción de los clips editados.')); return false;
    }
    setBusy(true);
    try {
      const next = await send<Job>('/jobs/' + job.id + '/tiktok', {
        ...series, first: Number(series.first) || 1, posting: texts,
        edits: Object.entries(series.edits).map(([id, value]) => ({id: Number(id), ...value})),
      }, 'PUT');
      setJob(next);
      setJobs(history => history.map(entry => entry.id === next.id ? next : entry));
      setSavedText('Textos guardados en esta sesión');
      return true;
    } catch (issue) { fail(issue); return false; }
    finally { setBusy(false); }
  }
  useEffect(() => { setSavedText(''); }, [posting, series]);
  const current = presets.find(item => item.id === profile);

  function fail(issue: unknown) {
    setError(issue instanceof Error ? issue.message : 'The app could not complete the request.');
  }

  async function reload() { setPresets(await get<Preset[]>('/profiles')); }
  function showJob(value: Job) {
    const restored = restoreDraft(value.tiktok);
    setSeries(restored.series); setPlan(emptyPlan()); setDelivery('');
    requested.current = undefined;
    if (video.current?.readyState) video.current.pause();
    setJob(value); setAsset(value.asset); setClip(undefined);
    setTrack((value.track ?? value.asset.media.audio[0]?.index)?.toString() ?? '');
    setGame(value.options?.game ?? '');
    setVisual(value.options?.visual ?? true);
    setFocus(value.options?.focus ?? 'auto');
    setWhisperModel(value.options?.whisper_model ?? 'base');
    setDuration(value.options?.duration?.toString() ?? '');
    setCount(value.options?.count ?? 5);
    setAudioOnly(value.transcription === 'audio');
    if (value.options?.profile_id && presets.some(p => p.id === value.options.profile_id))
      setProfile(value.options.profile_id);
    setCues(value.options?.cues ?? '');
    setSettings(false);
    setSelected(value.candidates.slice(0, 12).map(item => item.id));
    setPosting(restored.posting);
    setMoment('');
    setRangeStart(''); setRangeEnd('');
  }
  useEffect(() => {
    let alive = true;
    Promise.all([session(), get<Preset[]>('/profiles'), get<Job[]>('/jobs')]).then(([config, people, history]) => {
      if (!alive) return;
      setProfile(config.profile); setPresets(people); setJobs(history);
      setModels(config.whisper_models);
      if (config.export_root) setExportRoot(config.export_root);
      if (!config.whisper_models.includes('base') && config.whisper_models.includes('small')) setWhisperModel('small');
      const active = history.find(item => pending(item));
      if (active) showJob(active);
    }).catch(fail);
    return () => { alive = false; transfer.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!job || !running) return;
    const id = job.id;
    let alive = true;
    let timeout = 0;
    async function poll() {
      try {
        const latest = await get<Job>('/jobs/' + id);
        if (!alive) return;
        setNow(Date.now() / 1000);
        setJob(latest);
        if (!pending(latest)) {
          if (latest.state === 'ready' && latest.progress === 100)
            setSelected(latest.candidates.map(item => item.id));
          const copy = pendingCopy.current;
          pendingCopy.current = null;
          const batch = latest.exports.at(-1);
          if (copy?.job === id && latest.state === 'complete' && batch && latest.exports.length > copy.before) {
            setBusy(true);
            const path = '/jobs/' + id + '/exports/' + batch;
            try {
              const report = await get<Report>(path);
              setDelivery(await deliver('/api' + path, report, copy.plan, setDelivery));
            } catch (issue) {
              setDelivery(''); fail(issue);
            } finally { setBusy(false); }
          }
          setJobs(await get<Job[]>('/jobs'));
          return;
        }
      } catch (issue) {
        if (!alive) return;
        fail(issue);
      }
      if (alive) timeout = window.setTimeout(poll, 850);
    }
    timeout = window.setTimeout(poll, 250);
    return () => { alive = false; clearTimeout(timeout); };
  }, [job?.id, running]);

  function choose(id: string) {
    setProfile(id);
    setDuration('');
    void send('/profiles/' + id + '/active').catch(fail);
  }
  async function importFile(file?: File) {
    if (!file || busy || running || transfer.current || !profile) return;
    setError(''); setBusy(true); setTransferring(0);
    const controller = new AbortController();
    transfer.current = controller;
    try {
      const imported = await upload(file, setTransferring, controller.signal);
      setSeries(initialSeries()); setPlan(emptyPlan()); setDelivery('');
      setCues(''); setGame(''); setSettings(false);
      setWhisperModel(models.includes('base') ? 'base' : 'small');
      setAudioOnly(false);
      setAsset(imported); setJob(undefined); setClip(undefined); setSelected([]);
      setPosting({});
      setTrack(imported.media.audio[0]?.index.toString() ?? '');
    } catch (issue) {
      fail(issue);
    } finally {
      setBusy(false); setTransferring(undefined); transfer.current = null;
    }
  }
  async function start(path: string, options: unknown) {
    setError(''); setBusy(true);
    try {
      const next = await send<Job>(path, options);
      if (next.id !== job?.id) {
        setSeries(initialSeries()); setPlan(emptyPlan()); setDelivery('');
        setPosting({});
        setClip(undefined);
        setMoment('');
        setRangeStart(''); setRangeEnd('');
      }
      setJob(next); setSettings(false);
      setNow(Date.now() / 1000);
    } catch (issue) {
      fail(issue);
    } finally {
      setBusy(false);
    }
  }

  async function exportClips() {
    if (!job) return;
    if (selected.length > 12) {
      fail(new Error('Select up to 12 clips per export.'));
      return;
    }
    const edited = selected.filter(id => posting[id]).map(id => ({
      id, exact: true, title: posting[id].title.trim(), description: posting[id].description.trim(),
    }));
    if (edited.some(item => !item.title || !item.description)) {
      fail(new Error('Enter both a title and a description for each edited clip.'));
      return;
    }
    if (series.enabled && series.numbered && !/^[1-9][0-9]{0,5}$/.test(series.first)) {
      fail(new Error('El primer número debe estar entre 1 y 999999.'));
      return;
    }
    setDelivery('');
    pendingCopy.current = null;
    if (plan.group || selected.some(id => plan.clips[id]?.folder)) {
      try {
        selected.forEach((id, index) => {
          if (plan.group || plan.clips[id]?.folder) fileStem(plan.clips[id]?.name ?? '', index);
        });
      } catch (issue) { fail(issue); return; }
      pendingCopy.current = {job: job.id, before: job.exports.length, plan};
    }
    if (!await saveDraft()) { pendingCopy.current = null; return; }
    void start('/jobs/' + job.id + '/export', { clips: selected, fps, subtitles, overlays, posting: edited });
  }

  async function addManualClip(request: { position: number } | { start: number; end: number }) {
    if (!job || busy || running) return;
    setError(''); setBusy(true);
    try {
      const next = await send<Job>('/jobs/' + job.id + '/moments', request);
      const added = next.candidates.at(-1);
      setJob(next);
      setJobs(history => history.map(item => item.id === next.id ? next : item));
      if (added) {
        setClip(added);
        setSelected(items => items.length < 12 ? [...items, added.id] : items);
      }
      if ('position' in request) setMoment('');
      else { setRangeStart(''); setRangeEnd(''); }
    } catch (issue) {
      fail(issue);
    } finally {
      setBusy(false);
    }
  }

  function addMoment(value: string) {
    if (!job) return;
    try {
      const position = parseTimestamp(value);
      if (!Number.isFinite(position) || position >= job.asset.media.duration)
        throw new Error('Choose a moment inside the recording.');
      void addManualClip({ position });
    } catch (issue) { fail(issue); }
  }

  function saveRange() {
    if (!job) return;
    try {
      const start = parseTimestamp(rangeStart);
      const end = parseTimestamp(rangeEnd);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end > job.asset.media.duration)
        throw new Error('Choose a start and end inside the recording.');
      if (end <= start) throw new Error('The end must come after the start.');
      if (end - start < 0.25 || end - start > 180)
        throw new Error('Choose a clip between 0.25 and 180 seconds long.');
      void addManualClip({ start, end });
    } catch (issue) { fail(issue); }
  }

  function markPlayhead(setTime: (value: string) => void) {
    const player = video.current;
    if (!player || !player.readyState) {
      fail(new Error('Enter a timestamp if the recording cannot play in this browser.'));
      return;
    }
    const time = Math.min(player.currentTime, job?.asset.media.duration ?? player.currentTime);
    setError('');
    setTime((Math.floor(time * 1_000_000) / 1_000_000).toFixed(6).replace(/\.?0+$/, ''));
  }

  return <>
    <header className={styles.header}>
      <div className={styles.identity}><img src="/potaje.svg" width="34" height="34" alt="" /> Potaje Clipper</div>
      <nav aria-label="Main navigation">
        <button type="button" aria-current={page === 'workbench' ? 'page' : undefined}
          onClick={() => setPage('workbench')}>Workbench</button>
        <button type="button" aria-current={page === 'studio' ? 'page' : undefined}
          onClick={() => setPage('studio')}>Personality Studio</button>
      </nav>
      <span className={styles.local}><i /> Local workspace</span>
    </header>
    <main className={styles.main}>
      <div className={styles.hero}><div><h1>{page === 'workbench' ? (review ? 'Review highlights' : asset ? 'Find highlights' : 'Choose a recording') : 'Editorial preferences'}</h1>
        <p>{page === 'workbench' ? (review ? 'Preview each pick and select the clips to export.' : 'Choose the track with your voice for better reactions and captions.') :
          'Create a personality and use it on your next analysis.'}</p></div>
        {page === 'workbench' && review && <button type="button" aria-expanded={settings}
          onClick={() => setSettings(!settings)}>{settings ? 'Back to review' : 'New recording or reanalyze'}</button>}
      </div>
      {error && <div className={styles.error} role="alert">{error}
        <button type="button" aria-label="Dismiss error" onClick={() => setError('')}>Dismiss</button></div>}
      {page === 'studio' ? <Studio presets={presets} active={profile} choose={choose} reload={reload} fail={fail} /> :
        <div className={styles.grid} data-review={review && !settings} data-empty={!asset}>
          <div className={styles.controls}>
            <section className={styles.panel}>
              <h2>Import recording</h2>
              <div className={styles.drop} data-dragging={dragging}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); void importFile(e.dataTransfer.files[0]); }}>
                <span className={styles.dropIcon} aria-hidden="true">↑</span>
                <strong>{asset?.name ?? 'Drag a recording here'}</strong>
                <span>{asset ? asset.media.width + ' × ' + asset.media.height + ' · ' + clock(asset.media.duration) :
                  'MP4, MKV, MOV, WEBM or AVI'}</span>
                <input hidden ref={picker} type="file" accept=".mp4,.mkv,.mov,.webm,.avi" onChange={e => {
                  const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; void importFile(file);
                }} />
                <button type="button" disabled={busy || running || !profile}
                  onClick={() => picker.current?.click()}>{asset ? 'Change recording' : 'Browse files'}</button>
              </div>
              {transferring !== undefined && <div className={styles.transfer}>
                <p role="status">{transferring >= 1 ? 'Checking the recording…' : 'Copying recording locally…'}</p>
                <progress aria-label="Import progress" value={transferring} max={1} />
                <button type="button" onClick={() => transfer.current?.abort()}>Cancel import</button>
              </div>}
            </section>
            <section className={styles.panel}>
              <h2>Analysis settings</h2>
              <form onSubmit={e => {
                e.preventDefault();
                if (!asset) return;
                void start('/jobs/' + asset.id, { profile_id: profile, track: track ? Number(track) : null,
                  count, duration: duration ? Number(duration) : null, semantic: semantic && !audioOnly, audio_only: audioOnly,
                  game: game.trim(), visual, focus, cues: audioOnly ? '' : cues.trim(), whisper_model: whisperModel });
              }}>
                <fieldset className={styles.fields} disabled={busy || running}>
                  <label className={styles.wide}>Personality<select value={profile}
                    onChange={e => choose(e.target.value)}>
                    {presets.map(p => <option key={p.id} value={p.id}>{p.profile.name}</option>)}
                  </select></label>
                  {asset && asset.media.audio.length > 0 && <label className={styles.wide}>Audio track
                    <select value={track} onChange={e => setTrack(e.target.value)}>
                      {asset.media.audio.map((a, i) => <option key={a.index} value={a.index}>
                        Track {i + 1} · {a.label || a.codec}</option>)}
                    </select></label>}
                  <div className={styles.game + ' ' + styles.wide}>
                    <label className={styles.check}><input type="checkbox" checked={visual}
                      onChange={e => setVisual(e.target.checked)} /> Scan gameplay visuals</label>
                    <p>{visual ? 'Find action even when you’re silent. The first scan takes extra time and stays on this PC.' :
                      'Skip frame analysis for a faster first pass.'}</p>
                    <label>Game (optional)
                      <input list="games" value={game} maxLength={80} placeholder="Any game"
                        onChange={e => setGame(e.target.value)} />
                    </label>
                    <datalist id="games">{['Apex Legends', 'CS2', 'Elden Ring', 'Fortnite', 'GTA V',
                      'League of Legends', 'Minecraft', 'Rocket League', 'Valorant', 'Warzone'].map(name =>
                      <option value={name} key={name} />)}</datalist>
                    <p>Type any title to match it in speech. Listed games also have vocabulary and screen region hints.</p>
                  </div>
                  <label className={styles.wide}>Find moments with
                    <select value={focus} onChange={e => setFocus(e.target.value)}>
                      <option value="auto">Best mix</option>
                      <option value="gameplay">Gameplay · clutches and fails</option>
                      <option disabled={audioOnly} value="reactions">Surprise and laughter</option>
                      <option disabled={audioOnly} value="stories">Setup and payoff</option>
                    </select>
                  </label>
                  <label className={styles.wide}>Spoken cues (optional)
                    <input disabled={audioOnly} maxLength={120} placeholder="Ascent, sin balas, no puede ser"
                      value={cues} onChange={e => setCues(e.target.value)} />
                  </label>
                  <p className={styles.hint + ' ' + styles.wide}>{audioOnly ? 'No transcript or captions. Review activity peaks instead.' :
                    'Separate phrases with commas. Matches spoken words, so include things you say while playing.'}</p>
                  <label>Clips up to<input type="number" required min={1} max={12} value={count}
                    onChange={e => setCount(Number(e.target.value))} /></label>
                  <label>Duration (s)<input type="number" min={15} max={60} placeholder={String(current?.profile.duration ?? 30)}
                    value={duration} onChange={e => setDuration(e.target.value)} /></label>
                  <details className={styles.wide + ' ' + styles.tools}>
                    <summary>{audioOnly ? 'Skip speech' : 'Whisper ' + (whisperModel === 'base' ? 'Base' : 'Small') + (semantic ? ' + Qwen' : '')} · Options</summary>
                  <label className={styles.wide}>Transcription accuracy
                    <select disabled={audioOnly} value={whisperModel}
                      onChange={e => setWhisperModel(e.target.value as WhisperModel)}>
                      <option value="base" disabled={!models.includes('base')}>Fast · Whisper Base</option>
                      <option value="small" disabled={!models.includes('small')}>
                        Higher accuracy · Whisper Small{models.includes('small') ? '' : ' (not installed)'}
                      </option>
                    </select>
                  </label>
                  <label className={styles.check + ' ' + styles.wide}><input type="checkbox" disabled={audioOnly} checked={semantic && !audioOnly}
                    onChange={e => setSemantic(e.target.checked)} /> Use local Qwen ranking</label>
                  <label className={styles.check + ' ' + styles.wide}><input type="checkbox" checked={audioOnly}
                    onChange={e => {
                      setAudioOnly(e.target.checked);
                      if (e.target.checked && focus !== 'gameplay') setFocus('auto');
                    }} /> Skip transcription and captions</label>
                  <p className={styles.hint}>Small and Qwen take longer on CPU. Changing only the focus or cues reuses cached transcription.</p>
                  </details>
                </fieldset>
                <button className={styles.primary + ' ' + styles.full} disabled={!asset || !profile || busy || running}>
                  {review ? 'Analyze again' : 'Analyze recording'}</button>
              </form>
            </section>
            {jobs.length > 0 && <section className={styles.panel}>
              <h2>Recent jobs</h2>
              <ul className={styles.history}>{jobs.map(item => <li key={item.id}>
                <button type="button" disabled={busy || running} onClick={() => showJob(item)}>
                  <strong>{item.asset.name}</strong><span>{item.stage}</span></button>
              </li>)}</ul>
            </section>}
          </div>
          <div className={styles.workspace}>
            <section className={styles.panel}>
              <div className={styles.sectionHeading}><div><h2>Recording preview</h2>
                <p>{clip ? clip.title : (asset ? asset.name : 'Import an original recording to begin.')}</p>
              </div>{clip && <button type="button" onClick={() => { video.current?.pause(); setClip(undefined); }}>Full recording</button>}</div>
              {asset && <div className={styles.viewMode}>
                <button type="button" aria-pressed={!vertical} onClick={() => setVertical(false)}>Source</button>
                <button type="button" aria-pressed={vertical} onClick={() => setVertical(true)}>9:16 framing</button>
              </div>}
              <dialog ref={surface} className={editing ? styles.trim : styles.inlinePreview}
                aria-label={editing ? 'Ajustar clip' : 'Vista previa'}
                onCancel={event => {
                  event.preventDefault();
                  surface.current?.querySelector<HTMLButtonElement>('[data-cancel-trim]')?.click();
                }}>
              <div className={styles.video} data-vertical={!editing && vertical}><Preview key={(asset?.id ?? '') + previewRevision} asset={asset} clip={editing ? undefined : clip} video={video} requested={requested} />
                {!editing && vertical && visibleText?.top && <span className={styles.topText}>{visibleText.top}</span>}
                {!editing && vertical && visibleText?.bottom && <span className={styles.bottomText}>{visibleText.bottom}</span>}
              </div>
    {editing && job && <TrimEditor player={video} job={job} clip={editing} close={() => setEditing(undefined)}
      saved={next => {
        setJob(next);
        setJobs(history => history.map(entry => entry.id === next.id ? next : entry));
        setClip(next.candidates.find(entry => entry.id === editing.id));
        setEditing(undefined);
      }} />}
              </dialog>
              {asset && asset.media.codec === 'h264' && asset.media.audio.every(track => track.codec === 'aac') &&
                <QuickPreview key={asset.id} asset={asset} disabled={busy || running}
                  refresh={() => {
                    const player = video.current;
                    if (editing) return;
                    if (!player) { setPreviewRevision(old => old + 1); return; }
                    const resume = !player.paused;
                    const time = player.readyState ? player.currentTime : (clip?.start ?? 0);
                    player.addEventListener('loadedmetadata', () => {
                      player.currentTime = time;
                      if (resume) void player.play().catch(() => {});
                    }, {once: true});
                    player.load();
                  }} />}
              {job && <Activity job={job} clip={clip} video={video} seek={time => {
                const player = video.current;
                if (player?.readyState) {
                  player.pause();
                  setClip(undefined);
                  player.currentTime = time;
                } else { setMoment(String(time.toFixed(2))); setError('Preview unavailable. Open Trim to add the selected timestamp.'); }
              }} />}
              {clip && <p className={styles.nowPlaying}>{clock(clip.start)} – {clock(clip.end)} · {clip.description}</p>}
              {job && ['ready', 'complete'].includes(job.state) && <details className={styles.tools}>
                <summary>Trim or add a missed moment</summary>
                <form aria-label="Choose exact clip range" className={styles.export}
                  onSubmit={e => { e.preventDefault(); saveRange(); }}>
                  <label>Clip start (time)
                    <input value={rangeStart} placeholder="12:34" maxLength={18}
                      onChange={e => setRangeStart(e.target.value)} />
                  </label>
                  <button type="button" disabled={busy} onClick={() => markPlayhead(setRangeStart)}>Set start</button>
                  <label>Clip end (time)
                    <input value={rangeEnd} placeholder="12:54" maxLength={18}
                      onChange={e => setRangeEnd(e.target.value)} />
                  </label>
                  <button type="button" disabled={busy} onClick={() => markPlayhead(setRangeEnd)}>Set end</button>
                  <button type="submit" disabled={busy || !rangeStart.trim() || !rangeEnd.trim()}>Add custom clip</button>
                </form>
                <form className={styles.export}
                onSubmit={e => { e.preventDefault(); void addMoment(moment); }}>
                <label>Missed moment<input value={moment} placeholder="12:34" maxLength={18}
                  onChange={e => setMoment(e.target.value)} /></label>
                <button type="submit" disabled={busy || !moment.trim()}>Add at timestamp</button>
                <button type="button" disabled={busy} onClick={() => {
                  const player = video.current;
                  if (player && player.readyState) void addMoment(String(player.currentTime.toFixed(2)));
                  else fail(new Error('Enter a timestamp if the recording cannot play in this browser.'));
                }}>Add at playhead</button>
                </form>
              </details>}
            </section>
            <section className={styles.panel}>
              <div className={styles.sectionHeading}><div><h2>Highlights</h2>
                <p>{job?.candidates.length ? [job.profile.name, job.options?.game, job.ranking].filter(Boolean).join(' · ') :
                  'Suggestions will appear here after analysis.'}</p></div>
                {job && running && <button type="button" onClick={() =>
                  void send('/jobs/' + job.id + '/cancel').catch(fail)}>Cancel job</button>}
              </div>
              {job && <div role="status" className={styles.status}>
                <span>{job.stage}</span><span>{job.started ? clock((job.finished ?? now) - job.started) : ''}</span>
                {running && <progress aria-label="Processing progress" value={job.progress} max={100} />}
                {job.error && <p>{job.error}</p>}{job.notice && <p>{job.notice}</p>}
              </div>}
              {job && job.candidates.length > 0 && <>
                <div className={styles.selection}>
                  <strong>{selected.length} of {job.candidates.length} selected</strong>
                  <button type="button" disabled={running} onClick={() => setSelected(selected.length ?
                    [] : job.candidates.slice(0, 12).map(item => item.id))}>
                    {selected.length ? 'Clear selection' : job.candidates.length > 12 ? 'Select first 12' : 'Select all'}</button>
                </div>
                <ul className={styles.clips}>{job.candidates.map((item, index) => <li key={item.id} data-active={clip?.id === item.id}>

                  <label className={styles.check}><input type="checkbox" checked={selected.includes(item.id)}
                    disabled={running} aria-label={'Select ' + item.title}
                    onChange={e => setSelected(e.target.checked ? [...selected, item.id] :
                      selected.filter(id => id !== item.id))} /></label>
                  <div><strong>{item.manual ? '' : String(index + 1).padStart(2, '0') + '  ·  '}{posting[item.id]?.title ?? item.title}</strong><p>{stamp(item.start)} – {stamp(item.end)} ·
                    {' '}{(item.end - item.start).toFixed(1)} s · {item.original ? 'Ajustado' : item.manual ? 'Manual' : 'Score ' + item.score.toFixed(0)}</p>
                    <p className={styles.signals}>{item.reason}</p>
                    {Boolean(item.hashtags?.length) && <p>{item.hashtags?.join(' ')}</p>}

                    <details className={styles.posting}>
                      <summary>TikTok · título y textos</summary>
                      <fieldset disabled={busy || running} className={styles.clipText}>
                      <p>El título para publicar es independiente de los textos del video.</p>
                      <label>Título para TikTok<input maxLength={100} disabled={running}
                        value={posting[item.id]?.title ?? item.title} onChange={e => {
                          const title = e.target.value;
                          setPosting(previous => ({ ...previous, [item.id]: {
                            description: previous[item.id]?.description ?? item.description,
                            title,
                          } }));
                        }} /></label>
                      <label>Descripción<input maxLength={300} disabled={running}
                        value={posting[item.id]?.description ?? item.description} onChange={e => {
                          const description = e.target.value;
                          setPosting(previous => ({ ...previous, [item.id]: {
                            title: previous[item.id]?.title ?? item.title.slice(0, 100),
                            description,
                          } }));
                        }} /></label>
                      <ClipTexts clip={item} index={picks.findIndex(c => c.id === item.id)} series={series}
                        change={setSeries} posting={posting} preview={() => previewLabels(item)} />
                      <div className={styles.actions}>
                        <button type="button" className={styles.primary} onClick={() => void saveDraft()}>Guardar textos</button>
                        <CopyButton label="Copiar título" value={posting[item.id]?.title ?? item.title} />
                      </div>
                      <p role="status">{savedText}</p>
                      </fieldset>
                    </details></div>
                  <div className={styles.clipButtons}>
                  <button type="button" disabled={running || busy} onClick={() => {
                    if (video.current?.readyState) video.current.pause();
                    requested.current = undefined;
                    setEditing(item);
                  }}>Ajustar</button>
                  <button type="button" aria-pressed={clip?.id === item.id} onClick={() => {
                    const target = {...item};
                    requested.current = target;
                    setClip(target);
                  }}>{clip?.id === item.id ? 'Replay' : 'Preview'}</button></div>
                </li>)}</ul>
                <SeriesEditor clips={picks} series={series} change={setSeries} disabled={busy || running}
                  preview={previewLabels} />
                <div className={styles.actions}>
                  <button type="button" disabled={busy || running} onClick={() => void saveDraft()}>Guardar textos del grupo</button>
                  <span role="status">{savedText}</span>
                </div>
                <Destinations clips={picks}
                  plan={plan} change={setPlan} disabled={busy || running} />
                {delivery && <p className={styles.delivered} role="status">{delivery}</p>}
                <div className={styles.export}>
                  <label>Subtitles<select value={subtitles} onChange={e => setSubtitles(e.target.value)}>
                    <option value="sidecar">SRT file</option><option value="burn">Burn in + SRT</option>
                    <option value="social">Impact · center + SRT</option>
                    <option value="off">Off</option>
                  </select></label>
                  {subtitles === 'social' && <span className={styles.captionSample}>¡Qué jugada!</span>}
                  <label>Frame rate<select value={fps} onChange={e => setFps(Number(e.target.value))}>
                    <option value={30}>30 FPS</option><option value={60}>60 FPS</option>
                  </select></label>
                  <button className={styles.primary} disabled={running || busy || !selected.length}
                    onClick={exportClips}>
                    Export {selected.length} {selected.length === 1 ? 'clip' : 'clips'}</button>
                </div>
              </>}
              {job && [...job.exports].reverse().map(batch =>
                <Exports key={batch} job={job} batch={batch} folder={exportRoot} />)}
            </section>
          </div>
        </div>}
    </main>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);

