// The server never stores uploaded files. To still show the document beside its fields,
// the original is kept in this browser's IndexedDB, keyed by invoice id.
// Another device (or a cleared browser) will show the fields without the preview.

const DB = 'vouch-previews';
const STORE = 'files';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result);
    t.onerror = () => reject(t.error);
  });
}

export async function savePreview(id, blob, name) {
  try { await tx('readwrite', (s) => s.put({ blob, name, type: blob.type }, id)); } catch { /* storage unavailable */ }
}
export async function loadPreview(id) {
  try { return (await tx('readonly', (s) => s.get(id))) || null; } catch { return null; }
}
export async function deletePreview(id) {
  try { await tx('readwrite', (s) => s.delete(id)); } catch { /* ignore */ }
}
export async function clearPreviews() {
  try { await tx('readwrite', (s) => s.clear()); } catch { /* ignore */ }
}
