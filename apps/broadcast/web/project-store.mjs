const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('masterrec-broadcast', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('project');
    request.result.createObjectStore('media', { keyPath: 'id' });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function transaction(store, mode, operation) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = operation(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = tx.onerror = () => reject(tx.error || request.error);
  });
}

const recoveryKey = 'masterrec-broadcast-project';
let latest = 0;

export async function loadProject() {
  let recovery;
  try { recovery = JSON.parse(localStorage.getItem(recoveryKey)); } catch {}
  if (!Array.isArray(recovery?.scenes) || !Number.isFinite(recovery.savedAt)) recovery = null;
  const stored = await transaction('project', 'readonly', store => store.get('current')).catch(error => {
    if (recovery) return null;
    throw error;
  });
  const project = recovery && recovery.savedAt > (stored?.savedAt ?? 0) ? recovery : stored;
  latest = project?.savedAt ?? 0;
  // Preserve the unmodified legacy snapshot before studio normalizes any fields.
  if (project && !project.episodeVersion) {
    await transaction('project','readwrite', store => {
      const previous = store.get('before-1.7');
      previous.onsuccess = () => {
        if (!previous.result) store.add(project,'before-1.7');
      };
      return previous;
    });
  }
  return project;
}

export function saveProject(value) {
  latest = Math.max(Date.now(), latest + 1);
  const snapshot = { ...value, episodeVersion: 17, savedAt: latest };
  // An IndexedDB transaction may be canceled as the app window is closing.
  try { localStorage.setItem(recoveryKey, JSON.stringify(snapshot)); } catch {}
  return transaction('project', 'readwrite', store => store.put(snapshot, 'current'));
}
export const loadMedia = () => transaction('media', 'readonly', store => store.getAll());
export const loadPreviousEpisodes = async () => {
  const snapshot=await transaction('project','readonly',store=>store.get('before-1.7'));
  return Array.isArray(snapshot?.episodes) ? snapshot.episodes : [];
};
export async function addMedia(file, usage) {
  const asset = { id: crypto.randomUUID(), name: file.name, type: file.type, file };
  if (usage) asset.usage = usage;
  await transaction('media', 'readwrite', store => store.add(asset));
  return asset;
}
