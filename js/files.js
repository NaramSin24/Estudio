import * as db from './db.js';
import { $, esc, chip, form, toast, safeUrl, subjects, subjectOptions, confirmBox } from './ui.js';
import * as drive from './drive.js';
import * as pomo from './pomodoro.js';

const TYPES = { pdf: '📕', image: '🖼️', text: '📝', link: '🔗', other: '📄' };
export const kindOf = f => f.type === 'application/pdf' ? 'pdf' : f.type?.startsWith('image/') ? 'image'
  : (f.type?.startsWith('text/') ? 'text' : 'other');

export async function addFiles(fileList, subjectId = '', folderId = '') {
  const files = [...fileList];
  if (!files.length) return;
  if (!subjectId) {
    const r = await form(files.length > 1 ? `Guardar ${files.length} archivos` : `Guardar «${files[0].name}»`,
      [{ name: 'subjectId', label: 'Asignatura', type: 'select', options: subjectOptions() }]);
    if (!r) return;
    subjectId = r.subjectId;
  }
  try {
    for (const f of files) {
      await db.save({ type: 'file', name: f.name, mime: f.type, size: f.size, kind: kindOf(f), subjectId, folderId, tags: [], fav: false }, f);
    }
    toast(files.length > 1 ? `${files.length} archivos guardados` : 'Archivo guardado');
  } catch (e) {
    console.error(e);
    toast('No se ha podido guardar: puede que falte espacio');
  }
}

export async function editLink(item = {}, subjectId = '', folderId = '') {
  const r = await form(item.id ? 'Editar enlace' : 'Nuevo enlace', [
    { name: 'name', label: 'Nombre', value: item.name, required: true },
    { name: 'url', label: 'Dirección (Canva, vídeo, web…)', value: item.url, required: true },
  ]);
  if (!r) return;
  const url = safeUrl(r.url);
  if (!url) return toast('Esa dirección no es válida');
  await db.save({ type: 'file', kind: 'link', subjectId, folderId, tags: [], fav: false, ...item, name: r.name, url });
}

async function editItem(f) {
  const folders = db.list('folder');
  const where = [['|', 'Sin asignatura']];
  for (const s of subjects()) {
    where.push([`${s.id}|`, `${s.icon} ${s.name}`]);
    for (const d of folders.filter(d => d.subjectId === s.id))
      where.push([`${s.id}|${d.id}`, `   ${s.name} › ${folderPath(d.id).map(x => x.name).join(' › ')}`]);
  }
  const r = await form('Editar', [
    { name: 'name', label: 'Nombre', value: f.name, required: true },
    { name: 'where', label: 'Carpeta', type: 'select', options: where, value: `${f.subjectId}|${f.folderId}` },
    { name: 'tags', label: 'Etiquetas (separadas por comas)', value: f.tags?.join(', ') },
    { name: 'url', label: f.kind === 'link' ? 'Dirección' : 'Enlace del diseño en Canva (opcional)', value: f.url },
  ], { onDelete: () => db.remove(f.id) });
  if (!r) return;
  const [subjectId, folderId] = r.where.split('|');
  await db.save({ id: f.id, name: r.name, subjectId, folderId, url: safeUrl(r.url),
    tags: r.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean) });
}

export function folderPath(id) {
  const path = [];
  for (let d = db.get(id); d && path.length < 20; d = db.get(d.parentId)) path.unshift(d);
  return path;
}

export function fileCards(items, showSubject = true) {
  return items.map(f => `<article class="file" style="--c:${esc(db.get(f.subjectId)?.color || '#94a3b8')}">
    <button class="open" data-open="${f.id}"><span class="ico">${TYPES[f.kind] || TYPES.other}</span>
      <span class="txt"><b>${esc(f.name)}</b><small>${showSubject ? chip(f.subjectId) : ''}${(f.tags || []).map(t => `<em>#${esc(t)}</em>`).join(' ')}</small></span></button>
    ${f.url && f.kind !== 'link' ? `<a class="icon" href="${esc(safeUrl(f.url))}" target="_blank" rel="noopener" title="Abrir en Canva">🎨</a>` : ''}
    <button class="icon" data-fav="${f.id}" title="Favorito">${f.fav ? '★' : '☆'}</button>
    <button class="icon" data-edit="${f.id}" title="Editar">⋮</button></article>`).join('');
}

export function bindCards(root) {
  root.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openItem(db.get(b.dataset.open)));
  root.querySelectorAll('[data-fav]').forEach(b => b.onclick = () => db.save({ id: b.dataset.fav, fav: !db.get(b.dataset.fav).fav }));
  root.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editItem(db.get(b.dataset.edit)));
}

export async function openItem(f) {
  if (!f) return;
  localStorageSet(f.id);
  if (f.kind === 'link') { window.open(safeUrl(f.url), '_blank', 'noopener'); return; }
  let blob = await db.getBlob(f.id);
  if (!blob) {
    if (!f.driveId) return toast('Este archivo aún no está en Drive. Sincroniza en el otro dispositivo.');
    toast('Descargando de Drive…');
    try { blob = await drive.download(f.driveId); await db.putBlob(f.id, blob); }
    catch (e) { console.error(e); return toast('No se ha podido descargar. Revisa la conexión en Ajustes.'); }
  }
  blob = new Blob([blob], { type: f.mime });
  viewer(f, blob);
}

function localStorageSet(id) {
  try {
    const r = [id, ...recentIds().filter(x => x !== id)].slice(0, 12);
    localStorage.setItem('recent', JSON.stringify(r));
  } catch { /* sin almacenamiento */ }
}
export function recentIds() { try { return JSON.parse(localStorage.getItem('recent')) || []; } catch { return []; } }

export function closeViewer() { $('#viewer')?.close(); }

async function viewer(f, blob) {
  const url = URL.createObjectURL(blob);
  const d = document.createElement('dialog');
  d.id = 'viewer';
  d.innerHTML = `<header><button class="icon" data-x title="Cerrar">✕</button><b class="grow">${esc(f.name)}</b>
    <button class="btn ghost" data-pomo title="Empezar o pausar el Pomodoro">⏱ <span data-clock></span></button>
    <button class="icon" data-full title="Modo concentración">⛶</button>
    <button class="icon" data-zoom="-1" title="Alejar">−</button><button class="icon" data-zoom="1" title="Acercar">+</button>
    <a class="icon" href="${url}" download="${esc(f.name)}" title="Descargar">⤓</a></header><div class="pages"></div>`;
  document.body.append(d);
  let zoom = 1, pdf, observer, closed = false;
  const pages = $('.pages', d);
  d.onclose = () => {
    closed = true; observer?.disconnect(); pdf?.destroy();
    URL.revokeObjectURL(url); d.remove();
    if (document.fullscreenElement) document.exitFullscreen();
  };
  $('[data-x]', d).onclick = () => d.close();
  $('[data-pomo]', d).onclick = () => pomo.toggle(f.subjectId);
  $('[data-full]', d).onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  d.showModal();
  pomo.paint();

  const zoomable = f.kind === 'pdf' || f.kind === 'image';
  d.querySelectorAll('[data-zoom]').forEach(b => {
    b.hidden = !zoomable;
    b.onclick = () => { zoom = Math.min(3, Math.max(0.5, zoom + 0.25 * b.dataset.zoom)); draw(); };
  });

  async function draw() {
    if (f.kind === 'image') {
      pages.innerHTML = `<img src="${url}" alt="" style="width:${zoom * 100}%">`;
    } else if (f.kind === 'text') {
      pages.innerHTML = `<pre>${esc(await blob.text())}</pre>`;
    } else if (f.kind === 'pdf') {
      try {
        if (!pdf) {
          const lib = await import('../vendor/pdf.min.mjs');
          lib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.mjs', import.meta.url).href;
          pdf = await lib.getDocument({ data: await blob.arrayBuffer() }).promise;
        }
        if (closed) return;
        observer?.disconnect();
        const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
        const width = Math.min(pages.clientWidth - 16, 900) * zoom;
        pages.innerHTML = '';
        observer = new IntersectionObserver(es => es.forEach(async e => {
          if (!e.isIntersecting || e.target.firstChild) return;
          const canvas = document.createElement('canvas');
          e.target.append(canvas);
          const page = await pdf.getPage(+e.target.dataset.n);
          const base = page.getViewport({ scale: 1 });
          const ratio = Math.min(devicePixelRatio || 1, 2);
          const vp = page.getViewport({ scale: width / base.width * ratio });
          canvas.width = vp.width; canvas.height = vp.height;
          e.target.style.aspectRatio = `${base.width}/${base.height}`;
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        }), { root: pages, rootMargin: '600px' });
        for (let n = 1; n <= pdf.numPages; n++) {
          const box = document.createElement('div');
          box.className = 'page'; box.dataset.n = n;
          box.style.width = width + 'px'; box.style.aspectRatio = `${first.width}/${first.height}`;
          pages.append(box); observer.observe(box);
        }
      } catch (e) {
        console.error(e);
        pages.innerHTML = '<p class="empty">No se ha podido mostrar el PDF. Descárgalo con ⤓.</p>';
      }
    } else {
      pages.innerHTML = '<p class="empty">Este tipo de archivo no se puede ver aquí. Descárgalo con ⤓.</p>';
    }
  }
  draw();
}

export async function deleteFolder(folder) {
  const ids = [folder.id];
  for (let i = 0; i < ids.length; i++) ids.push(...db.list('folder').filter(d => d.parentId === ids[i]).map(d => d.id));
  if (!await confirmBox(`¿Borrar la carpeta «${folder.name}»? Los archivos de dentro no se borran: pasan a la carpeta superior.`)) return false;
  for (const f of db.list('file').filter(f => ids.includes(f.folderId))) await db.save({ id: f.id, folderId: folder.parentId || '' });
  await db.remove(...ids);
  return true;
}
