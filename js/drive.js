// Copia y sincronización con Google Drive (permiso drive.file: solo ve lo que crea la app).
import * as db from './db.js';
import { CLIENT_ID } from './config.js';

const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* */ } };

export const clientId = () => CLIENT_ID || get('clientId') || '';
export const setClientId = v => set('clientId', v);
export const connected = () => get('driveOn') === '1';
export const lastSync = () => +get('lastSync') || 0;
export const hasToken = () => !!token && Date.now() < expires;
let token = '', expires = 0, busy = null;

const loadScript = () => window.google?.accounts ? Promise.resolve() : new Promise((ok, ko) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.onload = ok; s.onerror = () => { s.remove(); ko(new Error('Sin conexión')); };
  document.head.append(s);
});
export const preload = () => { if (clientId()) loadScript().catch(() => {}); };

// Debe llamarse desde un toque del usuario: Google abre una ventana.
export async function signIn() {
  if (hasToken()) return;
  if (!clientId()) throw new Error('Falta el identificador de Google');
  await loadScript();
  await new Promise((ok, ko) => {
    google.accounts.oauth2.initTokenClient({
      client_id: clientId(), scope: SCOPE,
      callback: r => {
        if (r.error) return ko(new Error(r.error));
        token = r.access_token; expires = Date.now() + (r.expires_in - 60) * 1000; ok();
      },
      error_callback: e => ko(new Error(e.type || 'No se ha completado el acceso')),
    }).requestAccessToken({ prompt: connected() ? '' : 'consent' });
  });
  set('driveOn', '1');
}
export function signOut() { token = ''; set('driveOn', ''); set('lastSync', ''); }

async function call(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { ...opts.headers, Authorization: `Bearer ${token}` } });
  if (r.status === 401) token = '';
  if (!r.ok) throw Object.assign(new Error(`Drive ${r.status}`), { status: r.status });
  return r;
}
const find = async q => (await (await call(`${API}/files?pageSize=10&orderBy=createdTime&fields=files(id)&q=${encodeURIComponent(q + ' and trashed=false')}`)).json()).files[0]?.id;

async function folderId() {
  const found = await find("mimeType='application/vnd.google-apps.folder' and appProperties has { key='estudio' and value='root' }");
  if (found) return found;
  const r = await call(`${API}/files`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Estudio (copia de la app)', mimeType: 'application/vnd.google-apps.folder', appProperties: { estudio: 'root' } }) });
  return (await r.json()).id;
}

// Subida "resumable": admite archivos grandes.
async function upload(blob, meta, id) {
  const start = await call(`${UP}/files${id ? '/' + id : ''}?uploadType=resumable`, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(id ? {} : meta),
  });
  const r = await call(start.headers.get('Location'), { method: 'PUT', body: blob });
  return (await r.json()).id;
}
export const download = async id => {
  await signIn();
  return (await call(`${API}/files/${id}?alt=media`)).blob();
};

export function sync() { return busy ||= run().finally(() => busy = null); }

async function run() {
  await signIn();
  const root = await folderId();
  const dataId = await find(`'${root}' in parents and appProperties has { key='estudio' and value='data' }`);
  if (dataId) {
    const remote = await (await call(`${API}/files/${dataId}?alt=media`)).json();
    await db.merge(remote.records || []);
  }
  const local = new Set(await db.blobKeys());
  for (const f of db.list('file')) {
    if (f.driveId || !local.has(f.id)) continue;
    const id = await upload(await db.getBlob(f.id), { name: f.name, parents: [root], appProperties: { estudioId: f.id } });
    await db.save({ id: f.id, driveId: id });
  }
  // Lo borrado en la app va a la papelera de Drive (recuperable 30 días).
  for (const f of [...db.state.values()].filter(x => x.type === 'file' && x.deleted && x.driveId && !x.trashed)) {
    try {
      await call(`${API}/files/${f.driveId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
    } catch (e) { if (e.status !== 404) throw e; }
    await db.merge([{ ...f, trashed: true, updated: Date.now() }]);
  }
  const data = new Blob([JSON.stringify({ app: 'estudio', records: [...db.state.values()] })], { type: 'application/json' });
  await upload(data, { name: 'datos.json', parents: [root], appProperties: { estudio: 'data' } }, dataId);
  set('lastSync', String(Date.now()));
}
