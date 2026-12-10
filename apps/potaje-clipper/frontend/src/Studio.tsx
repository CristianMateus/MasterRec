import { useRef, useState } from 'react';
import type { Preset, Profile } from './api';
import { send } from './api';
import styles from './app.module.css';

const labels: Record<string, string> = { sarcasm: 'Sarcasm', dry_humor: 'Dry humor', absurdity: 'Absurdity',
  dark_humor: 'Dark humor', reactions: 'Reaction intensity', memes: 'Meme culture', commentary: 'Commentary' };

interface Props {
  presets: Preset[]; active: string; choose: (id: string) => void;
  reload: () => Promise<void>; fail: (error: unknown) => void;
}

export function Studio({ presets, active, choose, reload, fail }: Props) {
  const current = presets.find(item => item.id === active) ?? presets[0];
  if (!current) return null;
  return <ProfileEditor key={current.id} current={current} presets={presets} choose={choose} reload={reload} fail={fail} />;
}

function ProfileEditor({ current, presets, choose, reload, fail }: Omit<Props, 'active'> & { current: Preset }) {
  const [draft, setDraft] = useState<Profile>(current.profile);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function patch<K extends keyof Profile>(key: K, value: Profile[K]) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setStatus('');
  }
  async function save(path: string, value?: unknown, method?: string) {
    setBusy(true);
    setStatus('');
    try {
      const saved = await send<Preset>(path, value, method);
      setDraft(saved.profile);
      await reload();
      choose(saved.id);
      setStatus('Personality saved.');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }
  function download() {
    const file = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'potaje-personality.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  return <section className={styles.panel}>
    <div className={styles.sectionHeading}><div><h2>Personality Studio</h2>
      <p>Set what the editor should look for in your footage.</p></div></div>
    <form onSubmit={event => { event.preventDefault(); void save('/profiles/' + current.id, draft, 'PUT'); }}>
      <fieldset className={styles.fields} disabled={busy}>
        <label>Personality<select value={current.id} onChange={e => choose(e.target.value)}>
          {presets.map(p => <option key={p.id} value={p.id}>{p.profile.name}</option>)}
        </select></label>
        <label>Name<input required maxLength={80} value={draft.name} onChange={e => patch('name', e.target.value)} /></label>
        <label>Transcription language<select value={draft.language} onChange={e => patch('language', e.target.value)}>
          <option value="auto">Automatic</option><option value="es">Spanish</option><option value="en">English</option>
          <option value="pt">Portuguese</option><option value="fr">French</option>
        </select></label>
        <label>Regional dialect<input maxLength={120} value={draft.dialect} onChange={e => patch('dialect', e.target.value)} /></label>
        <label className={styles.wide}>Words Whisper should listen for
          <input maxLength={240} value={draft.hotwords} placeholder="sumercé, qué hubo, Bogotá, gamer tags"
            onChange={e => patch('hotwords', e.target.value)} />
          <small>Add recurring slang, names and game terms separated by commas.</small>
        </label>
        <label>Audience<input maxLength={120} value={draft.audience} onChange={e => patch('audience', e.target.value)} /></label>
        <label>Humor preferences<input maxLength={120} value={draft.humor} onChange={e => patch('humor', e.target.value)} /></label>
        <label>Content categories (comma-separated)<input maxLength={500} value={draft.categories.join(', ')}
          onChange={e => patch('categories', e.target.value.split(/, ?/))} /></label>
        <label>Content exclusions (comma-separated)<input maxLength={1000} value={draft.exclusions.join(', ')}
          onChange={e => patch('exclusions', e.target.value.split(/, ?/))} /></label>
        <label className={styles.wide}>Description<textarea maxLength={1000} rows={2} value={draft.description}
          onChange={e => patch('description', e.target.value)} /></label>
        <label className={styles.wide}>Editorial instructions<textarea maxLength={1800} rows={4}
          value={draft.instructions} onChange={e => patch('instructions', e.target.value)} /></label>
        {Object.entries(draft.weights).map(([key, value]) => <label key={key}>
          <span className={styles.rangeLabel}>{labels[key]} <span className={styles.rangeValue} aria-hidden="true">{value}</span></span>
          <input type="range" aria-label={labels[key]} min={0} max={100} value={value} onChange={e =>
            patch('weights', { ...draft.weights, [key]: Number(e.target.value) })} />
        </label>)}
        <label>Default clip duration (seconds)<input type="number" required min={15} max={60} value={draft.duration}
          onChange={e => patch('duration', Number(e.target.value))} /></label>
        <label>Caption color<select value={draft.captions.color}
          onChange={e => patch('captions', { ...draft.captions, color: e.target.value as 'white' | 'yellow' })}>
          <option value="white">White</option><option value="yellow">Yellow</option>
        </select></label>
        <label>Caption size<input type="number" min={36} max={78} required value={draft.captions.size}
          onChange={e => patch('captions', { ...draft.captions, size: Number(e.target.value) })} /></label>
        <label className={styles.wide}>Branding notes<input maxLength={120} value={draft.branding}
          onChange={e => patch('branding', e.target.value)} /></label>
      </fieldset>
      <div className={styles.actions}>
        <button className={styles.primary} disabled={busy}>Save personality</button>
        <button type="button" disabled={busy} onClick={() => void save('/profiles',
          { ...draft, name: draft.name.slice(0, 73) + ' copy' })}>Duplicate</button>
        <button type="button" disabled={busy} onClick={() => void save('/profiles', {
          ...presets[1].profile, name: 'New personality', description: '',
        })}>New personality</button>
        {current.built_in && <button type="button" disabled={busy}
          onClick={() => void save('/profiles/' + current.id + '/reset')}>Reset preset</button>}
        <button type="button" disabled={busy} onClick={() => input.current?.click()}>Import JSON</button>
        <button type="button" onClick={download}>Export JSON</button>
        <input ref={input} hidden type="file" accept=".json,application/json" onChange={async e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          try {
            if (file.size > 24 * 1024) throw new Error('Choose a personality JSON file under 24 KB.');
            await save('/profiles', JSON.parse(await file.text()));
          } catch (error) { fail(error); }
        }} />
      </div>
      <p role="status">{status}</p>
    </form>
  </section>;
}


