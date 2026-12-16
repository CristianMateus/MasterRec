import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, RefObject } from 'react';
import type { Clip, Job } from './api';
import { clock, parseTimestamp, send } from './api';
import styles from './app.module.css';

type Edge = 'start' | 'end';
type Cut = Pick<Clip, Edge>;

export function stamp(time: number) {
  const ms = Math.round(time * 1000);
  return clock(Math.floor(ms / 1000)) + '.' + String(ms % 1000).padStart(3, '0');
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const left = 30, width = 540;

export function TrimEditor({ job, clip, close, saved, player }: {
  player: RefObject<HTMLVideoElement | null>;
  job: Job; clip: Clip; close: () => void; saved: (job: Job) => void;
}) {
  const pendingTime = useRef(clip.start);
  const drag = useRef<{ id: number; edge?: Edge; origin: number; time: number; scale: number } | null>(null);
  const preview = useRef(false);
  const [cut, setCut] = useState<Cut>({ start: clip.start, end: clip.end });
  const [cursor, setCursor] = useState(clip.start);
  const [error, setError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const duration = job.asset.media.duration;
  const original = clip.original ?? clip;
  const around = (range: Cut, margin = 15) => ({
    start: Math.max(0, range.start - margin), end: Math.min(duration, range.end + margin),
  });
  const [view, setView] = useState(() => around(clip));
  const { start: from, end: to } = view;
  const x = (time: number) => left + width * clamp((time - from) / (to - from), 0, 1);
  const changed = cut.start !== clip.start || cut.end !== clip.end;

  useEffect(() => {
    const video = player.current;
    if (!video) { setUnsupported(true); return; }
    const ready = () => {
      video.pause();
      if (Math.abs(video.currentTime - pendingTime.current) > 0.04)
        video.currentTime = pendingTime.current;
      setUnsupported(false);
    };
    const sync = () => setCursor(video.currentTime);
    const failed = () => setUnsupported(true);
    if (video.readyState) ready();
    else setUnsupported(true);
    video.addEventListener('loadedmetadata', ready);
    video.addEventListener('timeupdate', sync);
    video.addEventListener('error', failed);
    return () => {
      video.removeEventListener('loadedmetadata', ready);
      video.removeEventListener('timeupdate', sync);
      video.removeEventListener('error', failed);
      if (video.readyState) video.pause();
    };
  }, [player]);

  // Browser timeupdate events can be farther apart than a fine trim.
  useEffect(() => {
    const video = player.current;
    if (!video) return;
    let frame = 0;
    function checkEnd() {
      if (!video || video.paused || !preview.current) return;
      if (video.currentTime >= cut.end) {
        video.pause();
        video.currentTime = cut.end;
      } else {
        frame = requestAnimationFrame(checkEnd);
      }
    }
    video.addEventListener('play', checkEnd);
    return () => {
      video.removeEventListener('play', checkEnd);
      cancelAnimationFrame(frame);
    };
  }, [cut.end]);

  function seek(time: number) {
    preview.current = false;
    pendingTime.current = time;
    setCursor(time);
    setSaveError('');
    const video = player.current;
    if (video?.readyState) {
      video.pause();
      video.currentTime = time;
    }
  }

  function limits(edge: Edge) {
    return edge === 'start' ? [Math.max(0, cut.end - 180), cut.end - 0.25]
      : [cut.start + 0.25, Math.min(duration, cut.start + 180)];
  }

  function change(edge: Edge, value: number, exact = false) {
    const [low, high] = limits(edge);
    if (!Number.isFinite(value) || (exact && (value < low || value > high))) {
      setError('Elige un punto entre ' + stamp(low) + ' y ' + stamp(high) + '.');
      return;
    }
    const time = clamp(Math.round(value * 1000) / 1000, low, high);
    const next = { ...cut, [edge]: time };
    setCut(next);
    if (time < from || time > to) setView({ ...view, [edge]: time });
    setError('');
    seek(edge === 'end' ? Math.max(next.start, time - 0.04) : time);
  }

  function begin(event: PointerEvent<SVGSVGElement>) {
    if (saving || drag.current || !event.isPrimary || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = (to - from) * 600 / (rect.width * width);
    const handle = (event.target as Element).closest('[data-handle]')?.getAttribute('data-handle');
    const edge = handle === 'start' || handle === 'end' ? handle : undefined;
    const time = edge ? cut[edge] : from + (event.clientX - rect.left - rect.width * left / 600) * scale;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, edge, origin: event.clientX, time, scale };
    if (!edge) seek(clamp(time, from, to));
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const delta = event.clientX - active.origin;
    const time = clamp(active.time + delta * active.scale, from, to);
    if (!active.edge) seek(time);
    else if (delta || cut[active.edge] !== active.time) change(active.edge, time);
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function play(start: number) {
    const video = player.current;
    if (!video) return;
    setSaveError('');
    preview.current = true;
    video.currentTime = start;
    void video.play().catch(() => setSaveError('No se pudo reproducir este formato en el navegador.'));
  }

  async function save() {
    if (saving || !changed || error) return;
    setSaveError('');
    setSaving(true);
    try {
      saved(await send<Job>('/jobs/' + job.id + '/trim', { id: clip.id, start: cut.start, end: cut.end }));
    } catch (issue) {
      setSaveError(issue instanceof Error ? issue.message : 'No se pudo guardar el ajuste.');
      setSaving(false);
    }
  }

  return <>
    <div className={styles.selection}>
      <h2 id="trim-title">Ajustar clip</h2>
      <strong>{(cut.end - cut.start).toFixed(2)} s</strong>
    </div>
    <p>{clip.title}</p>
    <fieldset disabled={saving}>
      <div className={styles.selection}>
        <span>Clic o arrastre para explorar. Arrastra los bordes verdes para cortar.</span>
        <button type="button" onClick={() => setView(around(cut))}>Centrar clip</button>
      </div>
      <div className={styles.contextRange}>
        {(['start', 'end'] as Edge[]).map(edge => {
          const before = edge === 'start';
          const available = before ? cut.start : duration - cut.end;
          const margin = Math.abs(view[edge] - cut[edge]);
          // Quadratic scale keeps short adjustments reachable on multi-hour recordings.
          return <label key={edge}>
            {before ? 'Antes' : 'Después'}
            <input type="range" min="0" max="1000" step="1" disabled={!available}
              aria-label={before ? 'Contexto anterior' : 'Contexto posterior'}
              aria-valuetext={stamp(margin)} dir={before ? 'rtl' : 'ltr'}
              value={available ? Math.round(1000 * Math.sqrt(margin / available)) : 0}
              onChange={event => {
                const offset = available * (event.currentTarget.valueAsNumber / 1000) ** 2;
                setView({ ...view, [edge]: before ? cut.start - offset : cut.end + offset });
              }} />
          </label>;
        })}
      </div>
      <svg viewBox="0 0 600 62" className={styles.trimTrack} aria-label="Línea de tiempo del clip"
        role="slider" tabIndex={0} aria-valuemin={from} aria-valuemax={to}
        aria-valuenow={clamp(cursor, from, to)} aria-valuetext={stamp(cursor)}
        onKeyDown={event => {
          if (saving || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          seek(clamp(cursor + (event.key === 'ArrowLeft' ? -0.1 : 0.1), from, to));
        }}
        onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={finish} onLostPointerCapture={finish}>
        <rect x={left} y="9" width={width} height="44" rx="5" fill="#363c44" />
        <rect x={x(cut.start)} y="9" width={x(cut.end) - x(cut.start)} height="44" fill="#415332" />
        {Array.from({length: 61}, (_, i) => <path key={i} d={'M' + (left + i * 9) + ' 10v' + (i % 5 ? 6 : 13)}
          stroke="#919c98" strokeWidth="1" />)}
        <path d={'M' + x(cursor) + ' 3v56'} stroke="white" strokeWidth="2" />
        {(['start','end'] as Edge[]).map(edge => {
          const pos = x(cut[edge]) - (edge === 'start' ? 24 : 0);
          return <g key={edge} data-handle={edge} transform={'translate(' + pos + ' 4)'}>
            <rect width="24" height="54" rx="6" fill="var(--lime)" />
            <path d="M10 18v18m4 -18v18" stroke="#24311b" strokeWidth="2" />
          </g>;
        })}
      </svg>
      <div className={styles.ticks}><span>{stamp(from)}</span><strong>Cabezal · {stamp(cursor)}</strong><span>{stamp(to)}</span></div>
      <div className={styles.trimTimes}>
        {(['start','end'] as Edge[]).map(edge => {
          const label = edge === 'start' ? 'Inicio' : 'Fin';
          return <div key={edge}>
            <label>{label}
              <input key={cut[edge]} defaultValue={stamp(cut[edge])} maxLength={18}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                onFocus={e => e.currentTarget.select()}
                onBlur={e => {
                  if (e.currentTarget.value === stamp(cut[edge])) return;
                  try { change(edge, parseTimestamp(e.currentTarget.value), true); }
                  catch { setError('Usa segundos o el formato hh:mm:ss.000.'); }
                  e.currentTarget.value = stamp(cut[edge]);
                }} />
            </label>
            {[-0.1, 0.1].map(step => <button type="button" key={step}
              aria-label={label + (step < 0 ? ' menos' : ' más') + ' 0,1 segundos'}
              onClick={() => change(edge, cut[edge] + step)}>{step < 0 ? '−' : '+'}0,1</button>)}
          </div>;
        })}
      </div>
      <div className={styles.actions}>
        <button type="button" disabled={unsupported} onClick={() => play(cut.start)}>▶ Probar corte</button>
        <button type="button" disabled={unsupported} onClick={() => play(Math.max(cut.start,cut.end - 3))}>Últimos 3 s</button>
        <button type="button" onClick={() => {
          const initial = { start: original.start, end: original.end };
          setCut(initial); setView(around(initial)); setError(''); seek(initial.start);
        }}>Restaurar original</button>
      </div>
      {(error || saveError) && <p role="alert">{error || saveError}</p>}
      <div className={styles.trimFooter}>
        <span>Duración de 0,25 a 180 s</span>
        <button type="button" data-cancel-trim onClick={close}>Cancelar</button>
        <button type="button" className={styles.primary} disabled={!changed || !!error} onClick={save}>
          {saving ? 'Guardando…' : 'Guardar ajuste'}</button>
      </div>
    </fieldset>
  </>;
}
