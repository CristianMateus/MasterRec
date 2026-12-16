import type { Clip, Posting, TikTokDraft } from './api';
import styles from './app.module.css';

type Labels = { top: string; bottom: string; enabled: boolean };
export type Series = {
  enabled: boolean; title: string; first: string; numbered: boolean;
  edits: Record<number, Partial<Labels>>;
};

export const initialSeries = (): Series => ({
  enabled: false, title: 'Momento random', first: '1', numbered: true, edits: {},
});

export function restoreDraft(draft?: TikTokDraft | null) {
  const posting: Record<number, Posting> = {};
  const series = initialSeries();
  if (draft) {
    series.enabled = draft.enabled;
    series.title = draft.title;
    series.first = String(draft.first);
    series.numbered = draft.numbered;
    for (const {id, enabled, top, bottom} of draft.edits) {
      series.edits[id] = { enabled: enabled ?? undefined, top: top ?? undefined, bottom: bottom ?? undefined };
    }
    for (const {id, title, description} of draft.posting) posting[id] = {title, description};
  }
  return {series, posting};
}

export function labelsFor(clip: Clip, index: number, posting: Record<number, Posting>, series: Series) {
  const custom = series.edits[clip.id];
  const suffix = series.numbered ? ' #' + (Number(series.first) + index) : '';
  const title = (posting[clip.id]?.title ?? clip.title).replace(/\s*#[\p{L}\d_]+/gu, '').trim();
  const short = Array.from(title);
  const bottom = short.length > 48 ? short.slice(0, 47).join('').replace(/\s+\S*$/, '') + '…' : title;
  return { id: clip.id, top: custom?.top ?? (series.title.trim() + suffix).trim(),
    bottom: custom?.bottom ?? bottom };
}

export function captionsFor(clips: Clip[], posting: Record<number, Posting>, series: Series) {
  return clips.flatMap((clip, index) => (series.edits[clip.id]?.enabled ?? series.enabled)
    ? [labelsFor(clip, index, posting, series)] : []);
}

export function ClipTexts({clip, index, series, change, posting, preview}: {
  clip: Clip; index: number; series: Series; change: (s: Series) => void;
  posting: Record<number, Posting>; preview: () => void;
}) {
  const {id, top, bottom} = labelsFor(clip, Math.max(index,0), posting, series);
  const custom = series.edits[id];
  function edit(update: Partial<Labels>) {
    change({ ...series, edits: { ...series.edits, [id]: { ...custom, ...update } } });
  }
  return <>
    <label>Textos en el video
      <select value={custom?.enabled == null ? 'group' : custom.enabled ? 'yes' : 'no'}
        onChange={e => edit({enabled: e.target.value === 'group' ? undefined : e.target.value === 'yes'})}>
        <option value="group">Usar grupo · {series.enabled ? 'con textos' : 'sin textos'}</option>
        <option value="yes">Personalizar este clip</option>
        <option value="no">Sin textos en este clip</option>
      </select>
    </label>
    {(custom?.enabled ?? series.enabled) && <>
      <label>Arriba<input value={top} maxLength={72} onChange={e => edit({top: e.target.value})} /></label>
      <label>Abajo<input value={bottom} maxLength={72} onChange={e => edit({bottom: e.target.value})} /></label>
      <p>Deja una línea en blanco para ocultarla.</p>
      <div className={styles.actions}>
        <button type="button" onClick={preview}>Ver en 9:16</button>
        <button type="button" onClick={() => edit({top: undefined, bottom: undefined})}>Texto automático</button>
      </div>
    </>}
  </>;
}

export function SeriesEditor({ series, change, clips, preview, disabled }: {
  series: Series; change: (value: Series) => void; clips: Clip[];
  preview: (clip: Clip) => void; disabled: boolean;
}) {
  return <fieldset disabled={disabled} className={styles.series}>
    <label className={styles.check}><input type="checkbox" checked={series.enabled}
      onChange={e => {
        change({...series, enabled: e.target.checked});
        if (e.target.checked && clips[0]) preview(clips[0]);
      }} /> Textos de TikTok arriba y abajo</label>
    {series.enabled && <>
      <div className={styles.seriesRow}>
        <label>Nombre de la serie<input value={series.title} maxLength={60}
          onChange={e => change({...series, title: e.target.value})} /></label>
        <label>Empezar en<input type="number" min={1} max={999999} disabled={!series.numbered}
          value={series.first} onChange={e => change({...series, first: e.target.value})} /></label>
      </div>
      <label className={styles.check}><input type="checkbox" checked={series.numbered}
        onChange={e => change({...series, numbered: e.target.checked})} /> Numerar en orden de exportación</label>
      <p>Usa «TikTok · título y textos» en cada clip para cambiar sus dos líneas o desactivarlas.</p>
    </>}
  </fieldset>;
}
