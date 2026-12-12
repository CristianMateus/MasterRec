import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import type { Asset, Clip, Job, Posting, Preset, Report, WhisperModel } from './api';
import { clock, get, pending, send, session, upload } from './api';
import { Studio } from './Studio';
import styles from './app.module.css';

function parseTimestamp(value: string): number {
  const parts = value.trim().replace(',', '.').split(':');
  if (parts.length > 3 || parts.some((part, i) =>
    !(i === parts.length - 1 ? /^\d+(?:\.\d+)?$/ : /^\d+$/).test(part)
    || (i > 0 && Number(part) >= 60))) {
    throw new Error('Enter a time in seconds, MM:SS or HH:MM:SS.');
  }
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}

function Preview({ asset, clip, video }: { asset?: Asset; clip?: Clip; video: RefObject<HTMLVideoElement | null> }) {
  const [unsupported, setUnsupported] = useState(false);
  useEffect(() => {
    const player = video.current;
    if (player && clip && player.readyState) {
      player.pause();
      player.currentTime = clip.start;
    }
  }, [clip, video]);
  if (!asset) return <div className={styles.emptyVideo}><span className={styles.play} aria-hidden="true">▶</span>
    <p>Your recording preview appears here</p></div>;
  if (unsupported) return <div className={styles.emptyVideo}><p>This recording can be analyzed, but the browser
    cannot preview its codec. Play the exported MP4 to review the result.</p></div>;
  return <video ref={video} aria-label="Recording preview" controls playsInline preload="metadata"
    src={'/api/media/' + asset.id} onError={() => setUnsupported(true)}
    onLoadedMetadata={() => { if (clip && video.current) video.current.currentTime = clip.start; }}
    onTimeUpdate={() => {
      if (video.current && clip && video.current.currentTime >= clip.end) video.current.pause();
    }} />;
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
  const [clip, setClip] = useState<Clip>();
  const [selected, setSelected] = useState<number[]>([]);
  const [track, setTrack] = useState('');
  const [duration, setDuration] = useState('');
  const [count, setCount] = useState(5);
  const [fps, setFps] = useState(30);
  const [subtitles, setSubtitles] = useState('social');
  const [semantic, setSemantic] = useState(true);
  const [audioOnly, setAudioOnly] = useState(false);
  const [models, setModels] = useState<WhisperModel[]>([]);
  const [exportRoot, setExportRoot] = useState('workspace/exports');
  const [whisperModel, setWhisperModel] = useState<WhisperModel>('base');
  const [posting, setPosting] = useState<Record<number, Posting>>({});
  const [busy, setBusy] = useState(false);
  const [transferring, setTransferring] = useState<number>();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now() / 1000);
  const picker = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [moment, setMoment] = useState('');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const transfer = useRef<AbortController | null>(null);
  const running = pending(job);
  const current = presets.find(item => item.id === profile);

  function fail(issue: unknown) {
    setError(issue instanceof Error ? issue.message : 'The app could not complete the request.');
  }

  async function reload() { setPresets(await get<Preset[]>('/profiles')); }
  function showJob(value: Job) {
    setJob(value); setAsset(value.asset); setClip(undefined);
    setTrack(value.asset.media.audio[0]?.index.toString() ?? '');
    setSelected(value.candidates.map(item => item.id));
    setPosting({});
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
      if (config.whisper_models.includes('small')) setWhisperModel('small');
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
        setPosting({});
        setClip(undefined);
        setMoment('');
        setRangeStart(''); setRangeEnd('');
      }
      setJob(next);
      setNow(Date.now() / 1000);
    } catch (issue) {
      fail(issue);
    } finally {
      setBusy(false);
    }
  }

  function exportClips() {
    if (!job) return;
    if (selected.length > 12) {
      fail(new Error('Select up to 12 clips per export.'));
      return;
    }
    const edited = selected.filter(id => posting[id]).map(id => ({
      id, title: posting[id].title.trim(), description: posting[id].description.trim(),
    }));
    if (edited.some(item => !item.title || !item.description)) {
      fail(new Error('Enter both a title and a description for each edited clip.'));
      return;
    }
    void start('/jobs/' + job.id + '/export', { clips: selected, fps, subtitles, posting: edited });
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
      <div className={styles.identity}><span className={styles.logo} aria-hidden="true">P</span> Potaje Clipper</div>
      <nav aria-label="Main navigation">
        <button type="button" aria-current={page === 'workbench' ? 'page' : undefined}
          onClick={() => setPage('workbench')}>Workbench</button>
        <button type="button" aria-current={page === 'studio' ? 'page' : undefined}
          onClick={() => setPage('studio')}>Personality Studio</button>
      </nav>
      <span className={styles.local}><i /> Local workspace</span>
    </header>
    <main className={styles.main}>
      <div className={styles.hero}><div><h1>{page === 'workbench' ? 'Clipping workbench' : 'Editorial preferences'}</h1>
        <p>{page === 'workbench' ? 'Your footage. Your personality. Your AI editor.' :
          'Create a personality and use it on your next analysis.'}</p></div></div>
      {error && <div className={styles.error} role="alert">{error}
        <button type="button" aria-label="Dismiss error" onClick={() => setError('')}>Dismiss</button></div>}
      {page === 'studio' ? <Studio presets={presets} active={profile} choose={choose} reload={reload} fail={fail} /> :
        <div className={styles.grid}>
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
                  whisper_model: whisperModel });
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
                  <label>Clips up to<input type="number" required min={1} max={12} value={count}
                    onChange={e => setCount(Number(e.target.value))} /></label>
                  <label>Duration (s)<input type="number" min={15} max={60} placeholder={String(current?.profile.duration ?? 30)}
                    value={duration} onChange={e => setDuration(e.target.value)} /></label>
                  <label className={styles.wide}>Transcription accuracy
                    <select disabled={audioOnly} value={whisperModel}
                      onChange={e => setWhisperModel(e.target.value as WhisperModel)}>
                      <option value="base">Fast · Whisper Base</option>
                      <option value="small" disabled={!models.includes('small')}>
                        Higher accuracy · Whisper Small{models.includes('small') ? '' : ' (not installed)'}
                      </option>
                    </select>
                  </label>
                  <label className={styles.check + ' ' + styles.wide}><input type="checkbox" disabled={audioOnly} checked={semantic && !audioOnly}
                    onChange={e => setSemantic(e.target.checked)} /> Use local Qwen ranking</label>
                  <label className={styles.check + ' ' + styles.wide}><input type="checkbox" checked={audioOnly}
                    onChange={e => setAudioOnly(e.target.checked)} /> Audio only (skip transcription)</label>
                </fieldset>
                <button className={styles.primary + ' ' + styles.full} disabled={!asset || !profile || busy || running}>
                  Analyze recording</button>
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
              </div>{clip && <button type="button" onClick={() => setClip(undefined)}>Full recording</button>}</div>
              <div className={styles.video}><Preview key={asset?.id} asset={asset} clip={clip} video={video} /></div>
              {job && ['ready', 'complete'].includes(job.state) && <>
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
              </>}
            </section>
            <section className={styles.panel}>
              <div className={styles.sectionHeading}><div><h2>Highlights</h2>
                <p>{job?.candidates.length ? job.profile.name + ' · ' + job.ranking :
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
                <ul className={styles.clips}>{job.candidates.map(item => <li key={item.id}>
                  <label className={styles.check}><input type="checkbox" checked={selected.includes(item.id)}
                    disabled={running} aria-label={'Select ' + item.title}
                    onChange={e => setSelected(e.target.checked ? [...selected, item.id] :
                      selected.filter(id => id !== item.id))} /></label>
                  <div><strong>{posting[item.id]?.title ?? item.title}</strong><p>{clock(item.start)} – {clock(item.end)} ·
                    {' '}{(item.end - item.start).toFixed(1)} s · {item.manual ? 'Manual' : 'Score ' + item.score.toFixed(0)}</p>
                    <p>{posting[item.id]?.description ?? item.description}</p>
                    {Boolean(item.hashtags?.length) && <p>{item.hashtags?.join(' ')}</p>}
                    <p>{item.reason}</p>
                    <details className={styles.posting}>
                      <summary>Edit title and description</summary>
                      <label>Title<input maxLength={100} disabled={running}
                        value={posting[item.id]?.title ?? item.title} onChange={e => {
                          const title = e.target.value;
                          setPosting(previous => ({ ...previous, [item.id]: {
                            description: previous[item.id]?.description ?? item.description,
                            title,
                          } }));
                        }} /></label>
                      <label>Description<input maxLength={300} disabled={running}
                        value={posting[item.id]?.description ?? item.description} onChange={e => {
                          const description = e.target.value;
                          setPosting(previous => ({ ...previous, [item.id]: {
                            title: previous[item.id]?.title ?? item.title.slice(0, 100),
                            description,
                          } }));
                        }} /></label>
                    </details></div>
                  <button type="button" onClick={() => setClip(item)}>Preview</button>
                </li>)}</ul>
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

