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

export const loadProject = () => transaction('project', 'readonly', store => store.get('current'));
export const saveProject = value => transaction('project', 'readwrite', store => store.put(value, 'current'));
export const loadMedia = () => transaction('media', 'readonly', store => store.getAll());
export async function addMedia(file) {
  const asset = { id: crypto.randomUUID(), name: file.name, type: file.type, file };
  await transaction('media', 'readwrite', store => store.add(asset));
  return asset;
}
