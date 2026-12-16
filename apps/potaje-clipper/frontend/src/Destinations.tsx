import { useState } from 'react';
import type { Clip, Report } from './api';
import styles from './app.module.css';

type Picker = { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle> };
type Target = { folder?: FileSystemDirectoryHandle; name?: string };
export type Plan = { group?: FileSystemDirectoryHandle; clips: Record<number, Target> };
export const emptyPlan = (): Plan => ({ clips: {} });
const picker = window as Window & Picker;

export function fileStem(value: string, index: number) {
  const stem = value.trim().replace(/\.mp4$/i, '') || 'clip-' + String(index + 1).padStart(2, '0');
  if (stem.length > 100 || /[<>:"/\\|?*\u0000-\u001f]|[. ]$/.test(stem)
    || /^(con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(stem))
    throw new Error('Elige un nombre válido sin rutas ni caracteres especiales.');
  return stem;
}

async function exists(folder: FileSystemDirectoryHandle, name: string) {
  try {
    await folder.getFileHandle(name);
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return false;
    if (error instanceof DOMException && error.name === 'TypeMismatchError') return true;
    throw error;
  }
}

async function freeName(folder: FileSystemDirectoryHandle, stem: string, subtitle: boolean) {
  for (let i = 0; i < 1000; i++) {
    const next = i ? stem + ' (' + (i + 1) + ')' : stem;
    if (!await exists(folder, next + '.mp4') && (!subtitle || !await exists(folder, next + '.srt'))) return next;
  }
  throw new Error('Elige otro nombre para este clip.');
}

export async function deliver(base: string, report: Report, plan: Plan, progress: (text: string) => void) {
  const saved: string[] = [], failed: number[] = [];
  for (const [index, entry] of report.clips.entries()) {
    const target = plan.clips[entry.selection.id];
    const folder = target?.folder ?? plan.group;
    if (!folder) continue;
    try {
      const stem = await freeName(folder, fileStem(target?.name ?? '', index), entry.subtitle);
      progress('Guardando en ' + folder.name + ' · ' + stem);
      for (const ext of entry.subtitle ? ['mp4', 'srt'] : ['mp4']) {
        const response = await fetch(base + '/' + (index + 1) + '/clip.' + ext, {redirect: 'error'});
        if (response.status !== 200 || !response.body) throw new Error('Archivo no disponible');
        const handle = await folder.getFileHandle(stem + '.' + ext, {create: true});
        if ((await handle.getFile()).size > 0) throw new Error('Archivo ocupado');
        await response.body.pipeTo(await handle.createWritable());
      }
      saved.push(folder.name + '/' + stem + '.mp4');
    } catch {
      failed.push(index + 1);
    }
  }
  const result = saved.length ? 'Guardado en ' + saved.join(' · ') : '';
  if (failed.length) throw new Error(result + ' No se completó la copia de los clips ' + failed.join(', ')
    + '. Revisa los permisos y el espacio. La exportación local sigue disponible.');
  return result;
}

export function Destinations({ clips, plan, change, disabled }: {
  clips: Clip[]; plan: Plan; change: (next: Plan) => void; disabled: boolean;
}) {
  const [message, setMessage] = useState('');
  function update(id: number, target: Target) {
    change({ ...plan, clips: { ...plan.clips, [id]: { ...plan.clips[id], ...target } } });
  }
  async function choose(id?: number) {
    setMessage('');
    try {
      const folder = await picker.showDirectoryPicker!({ mode: 'readwrite' });
      if (id === undefined) change({ ...plan, group: folder });
      else update(id, { folder });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError'))
        setMessage('No se pudo abrir esa carpeta. Prueba otra ubicación con permiso de escritura.');
    }
  }
  return <details className={styles.delivery}>
    <summary>Destino de exportación · {plan.group?.name ?? 'Carpeta habitual'}</summary>
    {!picker.showDirectoryPicker ? <p>Para elegir carpetas abre Potaje en Chrome o Edge. También puedes descargar los archivos del grupo terminado.</p> :
      <fieldset disabled={disabled}>
        <p>Conserva la exportación local y guarda una copia en la carpeta elegida. Mantén esta pestaña abierta hasta terminar.</p>
        <div className={styles.actions}>
          <button type="button" onClick={() => void choose()}>Carpeta del grupo</button>
          <button type="button" onClick={() => change(emptyPlan())}>Restablecer destinos</button>
        </div>
        {clips.map((clip, i) => {
          const target = plan.clips[clip.id];
          const folder = target?.folder ?? plan.group;
          return <div key={clip.id} className={styles.destinationRow}>
            <strong>{i + 1} · {clip.title}</strong>
            <div className={styles.actions}>
              <button type="button" onClick={() => void choose(clip.id)}>{target?.folder?.name ?? 'Otra carpeta'}</button>
              {target?.folder && <button type="button" onClick={() => update(clip.id, {folder: undefined})}>Usar destino del grupo</button>}
            </div>
            {folder && <label>Nombre en {folder.name}
              <input maxLength={100} value={target?.name ?? ''} placeholder={fileStem('',i) + '.mp4'}
                onChange={e => update(clip.id, {name:e.target.value})} />
            </label>}
          </div>;
        })}
        {message && <p role="alert">{message}</p>}
      </fieldset>}
  </details>;
}

export function SaveAgain({report, base}: {report: Report; base: string}) {
  const [plan, setPlan] = useState<Plan>(emptyPlan);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  if (!picker.showDirectoryPicker) return null;
  const clips = report.clips.map(row => row.selection);
  const chosen = clips.filter(clip => plan.group || plan.clips[clip.id]?.folder);
  async function copy() {
    if (!chosen.length || busy) return;
    setBusy(true);
    try {
      setMessage(await deliver(base, report, plan, setMessage));
    } catch (issue) {
      setMessage(issue instanceof Error ? issue.message : 'No se pudieron guardar las copias.');
    } finally { setBusy(false); }
  }
  return <details className={styles.delivery}>
    <summary>Guardar otra copia sin renderizar</summary>
    <Destinations clips={clips} plan={plan} change={setPlan} disabled={busy} />
    <div className={styles.actions}>
      <button type="button" disabled={!chosen.length || busy} onClick={() => void copy()}>
        Guardar {chosen.length} {chosen.length === 1 ? 'clip' : 'clips'}
      </button>
    </div>
    <p role="status">{message}</p>
  </details>;
}
