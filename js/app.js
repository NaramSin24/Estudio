import * as db from './db.js';
import { $, toast } from './ui.js';
import * as files from './files.js';
import * as pomo from './pomodoro.js';
import * as drive from './drive.js';
import { render, doSync } from './views.js';

const main = $('#main');
let queued = false;
function refresh() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const open = [...main.querySelectorAll('details')].map(d => d.open);
    render(main);
    main.querySelectorAll('details').forEach((d, i) => d.open = !!open[i]);
  });
}

// Copia automática mientras dure el permiso de Google (una hora); después basta tocar la nube.
let timer;
function autoSync() {
  clearTimeout(timer);
  if (!drive.hasToken()) return;
  timer = setTimeout(() => drive.sync().then(() => $('#sync').classList.remove('pending')).catch(e => console.error(e)), 8000);
}

async function start() {
  await db.open();
  navigator.storage?.persist?.();
  db.listeners.add(() => {
    // No se repinta el formulario de la PAU ni el buscador mientras se escribe.
    const typing = main.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]), select');
    if (location.hash !== '#tutorial' && (!/^#(pau|buscar|dudas)/.test(location.hash) || !typing)) refresh();
    $('#sync').classList.add('pending');
    autoSync();
  });
  addEventListener('hashchange', () => {
    files.closeViewer(); document.body.classList.remove('focusing');
    render(main); scrollTo(0, 0);
  });
  render(main);
  pomo.start();

  // Arrastrar archivos desde la carpeta de descargas
  addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dragging'); } });
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
  addEventListener('drop', e => {
    document.body.classList.remove('dragging');
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    files.addFiles(e.dataTransfer.files, main.dataset.subject, main.dataset.folder);
  });

  // "Abrir con" en el Chromebook
  window.launchQueue?.setConsumer(async p => {
    if (p.files?.length) files.addFiles(await Promise.all(p.files.map(h => h.getFile())));
  });
  takeShared();

  drive.preload();
  const sync = $('#sync');
  sync.onclick = async () => {
    if (!drive.connected()) return location.hash = '#ajustes';
    await doSync(); if (drive.hasToken()) sync.classList.remove('pending'); refresh();
  };
  addEventListener('offline', () => toast('Sin conexión: la app sigue funcionando'));

  addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('focusing'); });

  updates();
}

// Archivos enviados con "Compartir" (los deja el service worker en una caché)
async function takeShared() {
  if (!('caches' in window)) return;
  const cache = await caches.open('compartido');
  const keys = await cache.keys();
  const got = [];
  for (const k of keys) {
    const r = await cache.match(k);
    got.push(new File([await r.blob()], decodeURIComponent(r.headers.get('X-Name') || 'archivo'), { type: r.headers.get('Content-Type') || '' }));
    await cache.delete(k);
  }
  if (got.length) files.addFiles(got);
}

function updates() {
  if (!('serviceWorker' in navigator)) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    if (!reg) return;
    const offer = w => {
      const bar = $('#update');
      bar.hidden = false;
      bar.querySelector('button').onclick = () => w.postMessage('activar');
    };
    if (reg.waiting && had) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && had) offer(w); });
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) location.reload(); });
}

start().catch(e => { console.error(e); main.textContent = 'No se ha podido abrir la app. Comprueba que no estás en modo incógnito.'; });
