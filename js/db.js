// Datos en IndexedDB. Cada registro lleva "updated" y "deleted" para poder fusionar copias.
const NAME = 'estudio';
let db;
export const state = new Map();
export const listeners = new Set();

const req = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const done = t => new Promise((ok, ko) => { t.oncomplete = ok; t.onerror = t.onabort = () => ko(t.error); });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function open() {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('records', { keyPath: 'id' });
    r.result.createObjectStore('blobs');
  };
  db = await req(r);
  await reload();
}
export async function reload() {
  const all = await req(db.transaction('records').objectStore('records').getAll());
  state.clear();
  for (const x of all) state.set(x.id, x);
}
export const list = type => [...state.values()].filter(x => x.type === type && !x.deleted);
export const get = id => { const x = state.get(id); return x && !x.deleted ? x : undefined; };

function changed() { for (const f of listeners) f(); }

async function write(records) {
  const t = db.transaction('records', 'readwrite');
  for (const x of records) t.objectStore('records').put(x);
  await done(t);
  for (const x of records) state.set(x.id, x);
}
export async function save(data, blob) {
  const rec = { ...state.get(data.id), ...data, id: data.id || uid(), updated: Date.now() };
  rec.created ||= rec.updated;
  if (blob) await putBlob(rec.id, blob);
  await write([rec]);
  changed();
  return rec;
}
export async function remove(...ids) {
  const recs = ids.map(id => state.get(id)).filter(Boolean)
    .map(x => ({ ...x, deleted: true, updated: Date.now() }));
  await write(recs);
  const t = db.transaction('blobs', 'readwrite');
  for (const id of ids) t.objectStore('blobs').delete(id);
  await done(t);
  changed();
}
export async function putBlob(id, blob) {
  const t = db.transaction('blobs', 'readwrite');
  t.objectStore('blobs').put(blob, id);
  await done(t);
}
export const getBlob = id => req(db.transaction('blobs').objectStore('blobs').get(id));
export const blobKeys = () => req(db.transaction('blobs').objectStore('blobs').getAllKeys());

// Fusiona registros llegados de otra copia: gana el más reciente.
export async function merge(incoming) {
  const newer = incoming.filter(x => x && x.id && x.type &&
    (!state.has(x.id) || (x.updated || 0) > (state.get(x.id).updated || 0)));
  if (!newer.length) return 0;
  await write(newer);
  const t = db.transaction('blobs', 'readwrite');
  for (const x of newer) if (x.deleted) t.objectStore('blobs').delete(x.id);
  await done(t);
  changed();
  return newer.length;
}
