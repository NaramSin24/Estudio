import * as db from './db.js';
import { $, esc, today, daysTo, niceDate, countdown, subjects, color, chip, subjectOptions, form, toast } from './ui.js';
import * as files from './files.js';
import * as pomo from './pomodoro.js';
import * as drive from './drive.js';

const go = hash => location.hash = hash;
const empty = t => `<p class="empty">${t}</p>`;
const bySort = k => (a, b) => String(a[k]).localeCompare(String(b[k]));
const on = (root, sel, fn) => root.querySelectorAll(sel).forEach(e => e.onclick = () => fn(e));

const PAU = [['Convocatoria ordinaria', '2027-06-01', '1, 2 y 3 de junio de 2027'], ['Extraordinaria', '2027-06-30', '30 de junio, 1 y 2 de julio de 2027']];
const nextPau = () => PAU.find(p => daysTo(p[1]) >= 0);

/* ---------- Asignaturas ---------- */
const ICONS = ['📘', '📗', '📙', '📕', '📐', '🔬', '🧪', '🧬', '🌍', '🏛️', '🧠', '🗣️', '🇬🇧', '✍️', '🎨', '🎵', '⚽', '💻', '📊', '⭐'];
const PALETTE = ['#4f46e5', '#db2777', '#059669', '#d97706', '#0284c7', '#7c3aed', '#dc2626', '#0d9488'];

export async function editSubject(s = {}) {
  const r = await form(s.id ? 'Editar asignatura' : 'Nueva asignatura', [
    { name: 'name', label: 'Nombre', value: s.name, required: true },
    { name: 'color', label: 'Color', type: 'color', value: s.color || PALETTE[db.list('subject').length % PALETTE.length] },
    { name: 'icon', label: 'Icono', type: 'select', value: s.icon || ICONS[0], options: ICONS.map(i => [i, i]) },
    ...(s.id ? [{ name: 'archived', label: 'Estado', type: 'select', value: s.archived ? '1' : '', options: [['', 'Activa'], ['1', 'Archivada']] }] : []),
  ], { onDelete: s.id ? async () => { await db.remove(s.id); go('#asignaturas'); toast('Asignatura borrada. Sus apuntes siguen en el buscador.'); } : null });
  if (r) await db.save({ id: s.id, type: 'subject', ...r, archived: !!r.archived });
}

/* ---------- Tareas ---------- */
const sortedTasks = () => db.list('task').filter(t => !t.done || t.doneOn === today()).sort((a, b) => a.done - b.done || a.created - b.created);
function taskBlock() {
  return `<section class="card"><h2>Tareas de hoy</h2><ul class="list">${sortedTasks().map(t => `<li>
      <label class="check"><input type="checkbox" data-task="${t.id}" ${t.done ? 'checked' : ''}><span><span class="${t.done ? 'done' : ''}">${esc(t.text)}</span>${t.subjectId ? `<small>${chip(t.subjectId)}</small>` : ''}</span></label>
      <button class="icon" data-deltask="${t.id}" title="Quitar">✕</button></li>`).join('') || '<li class="muted">Nada pendiente.</li>'}</ul>
    <button class="btn" data-addtask>+ Tarea</button></section>`;
}
function bindTasks(root) {
  root.querySelectorAll('[data-task]').forEach(c => c.onchange = () => db.save({ id: c.dataset.task, done: c.checked, doneOn: c.checked ? today() : '' }));
  on(root, '[data-deltask]', b => db.remove(b.dataset.deltask));
  on(root, '[data-addtask]', async () => {
    const r = await form('Nueva tarea', [{ name: 'text', label: '¿Qué hay que hacer?', required: true },
      { name: 'subjectId', label: 'Asignatura', type: 'select', options: subjectOptions() }]);
    if (r) await db.save({ type: 'task', done: false, ...r });
  });
}

/* ---------- Exámenes y entregas ---------- */
const exams = () => db.list('exam').sort(bySort('date'));
const examRows = list => list.map(e => `<li class="bar" style="--c:${esc(color(e.subjectId))}">
  <button class="plain grow" data-exam="${e.id}"><b>${esc(e.title)}</b><small>${esc(e.kind)} · ${niceDate(e.date)} ${chip(e.subjectId)}</small></button>
  <span class="badge ${daysTo(e.date) >= 0 && daysTo(e.date) <= 3 ? 'urgent' : ''}">${countdown(e.date)}</span></li>`).join('');
async function editExam(e = {}) {
  const r = await form(e.id ? 'Editar' : 'Nuevo examen o entrega', [
    { name: 'title', label: 'Título', value: e.title, required: true },
    { name: 'kind', label: 'Tipo', type: 'select', value: e.kind, options: [['Examen', 'Examen'], ['Entrega', 'Entrega']] },
    { name: 'date', label: 'Fecha', type: 'date', value: e.date || today(), required: true },
    { name: 'subjectId', label: 'Asignatura', type: 'select', value: e.subjectId, options: subjectOptions() },
  ], { onDelete: e.id ? () => db.remove(e.id) : null });
  if (r) await db.save({ id: e.id, type: 'exam', ...r });
}
const bindExams = root => { on(root, '[data-exam]', b => editExam(db.get(b.dataset.exam))); on(root, '[data-addexam]', () => editExam()); };

/* ---------- Inicio ---------- */
function home(root) {
  const h = new Date().getHours(), pau = nextPau();
  const minutes = db.list('session').filter(s => s.date === today()).reduce((a, s) => a + s.minutes, 0);
  const due = db.list('card').filter(c => c.due <= today()).length;
  const classes = db.list('class').filter(c => +c.day === new Date().getDay()).sort(bySort('start'));
  const recent = files.recentIds().map(db.get).filter(Boolean).slice(0, 5);
  const favs = db.list('file').filter(f => f.fav);
  root.innerHTML = `<h1>${h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'}</h1>
  <p class="muted">${new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
  <div class="stats">
    ${pau ? `<a class="stat" href="#pau"><b>${daysTo(pau[1])}</b>días para la PAU</a>` : ''}
    <a class="stat" href="#tarjetas"><b>${due}</b>${due === 1 ? 'tarjeta' : 'tarjetas'} por repasar</a>
    <a class="stat" href="#pomodoro"><b>${minutes}</b>min estudiados hoy</a></div>
  ${subjects().length ? '' : `<section class="card"><h2>Empieza creando tus asignaturas</h2><button class="btn" data-addsubject>+ Asignatura</button></section>`}
  <div class="grid">${taskBlock()}
    <section class="card"><h2>Próximos exámenes y entregas</h2><ul class="list">${examRows(exams().filter(e => daysTo(e.date) >= 0).slice(0, 4)) || '<li class="muted">No hay ninguno apuntado.</li>'}</ul><button class="btn" data-addexam>+ Añadir</button></section>
    <section class="card"><h2>Clases de hoy</h2><ul class="list">${classes.map(c => `<li class="bar" style="--c:${esc(color(c.subjectId))}"><b>${esc(c.start)}</b><span class="grow">${esc(db.get(c.subjectId)?.name || c.label)}</span><small>${esc(c.room)}</small></li>`).join('') || '<li class="muted">Hoy no hay clases.</li>'}</ul><a href="#calendario">Ver horario</a></section>
  </div>
  ${favs.length ? `<h2>Favoritos</h2><div class="files">${files.fileCards(favs)}</div>` : ''}
  ${recent.length ? `<h2>Recientes</h2><div class="files">${files.fileCards(recent)}</div>` : ''}`;
  bindTasks(root); bindExams(root); files.bindCards(root);
  on(root, '[data-addsubject]', () => editSubject());
}

/* ---------- Asignaturas y carpetas ---------- */
function subjectList(root) {
  const active = subjects(), archived = subjects(true).filter(s => s.archived), all = db.list('file');
  const count = s => { const n = all.filter(f => f.subjectId === s.id).length; return `${n} ${n === 1 ? 'elemento' : 'elementos'}`; };
  const tile = s => `<a class="tile" style="--c:${esc(s.color)}" href="#asignatura/${s.id}"><span>${esc(s.icon)}</span><b>${esc(s.name)}</b><small>${count(s)}</small></a>`;
  const loose = all.filter(f => !db.get(f.subjectId));
  root.innerHTML = `<div class="row"><h1 class="grow">Asignaturas</h1><button class="btn" data-add>+ Asignatura</button></div>
    <div class="tiles">${active.map(tile).join('') || empty('Todavía no hay asignaturas.')}</div>
    ${archived.length ? `<h2>Archivadas</h2><div class="tiles">${archived.map(tile).join('')}</div>` : ''}
    ${loose.length ? `<h2>Sin asignatura</h2><div class="files">${files.fileCards(loose)}</div>` : ''}`;
  on(root, '[data-add]', () => editSubject());
  files.bindCards(root);
}

function subjectView(root, sid, fid = '') {
  const s = db.get(sid);
  if (!s) return go('#asignaturas');
  const folder = db.get(fid);
  fid = folder ? fid : '';
  const folders = db.list('folder').filter(d => d.subjectId === sid && (d.parentId || '') === fid).sort(bySort('name'));
  const items = db.list('file').filter(f => f.subjectId === sid && (db.get(f.folderId) ? f.folderId : '') === fid).sort(bySort('name'));
  root.innerHTML = `<nav class="crumbs"><a href="#asignaturas">Asignaturas</a> › <a href="#asignatura/${sid}">${esc(s.name)}</a>${files.folderPath(fid).map(d => ` › <a href="#asignatura/${sid}/${d.id}">${esc(d.name)}</a>`).join('')}</nav>
    <div class="row head" style="--c:${esc(s.color)}"><h1 class="grow">${esc(s.icon)} ${esc(folder?.name || s.name)}</h1>
      <button class="btn ghost" data-editit>${folder ? 'Renombrar' : 'Editar'}</button>${folder ? '<button class="btn danger" data-delfolder>Borrar</button>' : ''}</div>
    <div class="row wrap"><label class="btn">+ Subir archivos<input type="file" multiple hidden data-up></label>
      <label class="btn ghost">📷 Foto<input type="file" accept="image/*" capture="environment" hidden data-up></label>
      <button class="btn ghost" data-newfolder>+ Carpeta</button><button class="btn ghost" data-link>+ Enlace</button></div>
    <div class="folders">${folders.map(d => `<a class="folder" style="--c:${esc(s.color)}" href="#asignatura/${sid}/${d.id}">📁 ${esc(d.name)}</a>`).join('')}</div>
    <div class="files drop">${files.fileCards(items, false) || empty('Arrastra aquí los PDF de Canva o usa «Subir archivos».')}</div>`;
  root.querySelectorAll('[data-up]').forEach(i => i.onchange = () => files.addFiles(i.files, sid, fid));
  on(root, '[data-link]', () => files.editLink({}, sid, fid));
  on(root, '[data-newfolder]', async () => {
    const r = await form('Nueva carpeta', [{ name: 'name', label: 'Nombre (tema, evaluación…)', required: true }]);
    if (r) await db.save({ type: 'folder', subjectId: sid, parentId: fid, name: r.name });
  });
  on(root, '[data-editit]', async () => {
    if (!folder) return editSubject(s);
    const r = await form('Renombrar carpeta', [{ name: 'name', label: 'Nombre', value: folder.name, required: true }]);
    if (r) await db.save({ id: folder.id, name: r.name });
  });
  on(root, '[data-delfolder]', async () => {
    const parent = folder.parentId;
    if (await files.deleteFolder(folder)) go(`#asignatura/${sid}${parent ? '/' + parent : ''}`);
  });
  files.bindCards(root);
  root.dataset.subject = sid; root.dataset.folder = fid;
}

/* ---------- Buscador ---------- */
let query = '';
const plain = t => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
function search(root) {
  root.innerHTML = `<h1>Buscar</h1><input type="search" id="q" placeholder="Nombre, etiqueta o asignatura" value="${esc(query)}">
    <div class="row wrap" id="tags"></div><div class="files" id="results"></div>`;
  const input = $('#q', root), results = $('#results', root);
  const run = () => {
    query = input.value;
    const words = plain(query).replace(/#/g, '').split(/\s+/).filter(Boolean);
    const hits = db.list('file').filter(f => {
      const hay = plain(`${f.name} ${(f.tags || []).join(' ')} ${db.get(f.subjectId)?.name || ''}`);
      return words.every(w => hay.includes(w));
    }).sort((a, b) => b.created - a.created);
    results.innerHTML = files.fileCards(words.length ? hits : hits.slice(0, 20)) || empty('No hay resultados.');
    files.bindCards(results);
  };
  $('#tags', root).innerHTML = [...new Set(db.list('file').flatMap(f => f.tags || []))].sort().map(t => `<button class="btn ghost" data-tag="${esc(t)}">#${esc(t)}</button>`).join('');
  on(root, '[data-tag]', b => { input.value = b.dataset.tag; run(); });
  input.oninput = run; run();
}

/* ---------- Pomodoro y concentración ---------- */
function pomodoroView(root) {
  const c = pomo.config;
  root.innerHTML = `<div class="focusbox"><div class="row center">${Object.entries(pomo.NAMES).map(([k, n]) => `<button class="btn ghost" data-mode="${k}">${n}</button>`).join('')}</div>
    <div class="ring"><span data-clock></span></div>
    <select id="psub">${subjectOptions('¿Qué estás estudiando?').map(([k, l]) => `<option value="${k}" ${k === pomo.s.subjectId ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <div class="row center"><button class="btn big" data-run></button><button class="btn ghost" data-reset>Reiniciar</button></div>
    <div class="row center"><button class="btn ghost" data-full>⛶ Modo concentración</button><button class="btn ghost" data-conf>Ajustar tiempos</button></div></div>
    <div class="grid">${taskBlock()}<section class="card"><h2>Apuntes a mano</h2><div class="files">${files.fileCards(files.recentIds().map(db.get).filter(Boolean).slice(0, 5)) || empty('Aquí saldrán los últimos que abras.')}</div></section></div>`;
  on(root, '[data-mode]', b => pomo.setMode(b.dataset.mode));
  on(root, '[data-run]', () => { try { if (Notification.permission === 'default') Notification.requestPermission(); } catch { /* */ } pomo.toggle(); });
  on(root, '[data-reset]', () => pomo.reset());
  $('#psub', root).onchange = e => pomo.setSubject(e.target.value);
  on(root, '[data-full]', () => {
    const active = document.body.classList.toggle('focusing');
    if (active) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen();
  });
  on(root, '[data-conf]', async () => {
    const num = (name, label) => ({ name, label, type: 'number', value: c[name], required: true });
    const r = await form('Tiempos (minutos)', [num('focus', 'Concentración'), num('short', 'Descanso'), num('long', 'Descanso largo'), num('every', 'Descanso largo cada… pomodoros'),
      { name: 'sound', label: 'Sonido al terminar', type: 'select', value: c.sound ? '1' : '', options: [['1', 'Sí'], ['', 'No']] }]);
    if (r) pomo.setConfig({ focus: Math.max(1, +r.focus || 25), short: Math.max(1, +r.short || 5), long: Math.max(1, +r.long || 15), every: Math.max(1, +r.every || 4), sound: !!r.sound });
  });
  bindTasks(root); files.bindCards(root); pomo.paint();
}

/* ---------- Calendario y horario ---------- */
let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
async function editClass(c = {}) {
  const r = await form(c.id ? 'Editar clase' : 'Nueva clase', [
    { name: 'day', label: 'Día', type: 'select', value: c.day || 1, options: DAYS.map((d, i) => [i + 1, d]) },
    { name: 'start', label: 'Empieza', type: 'time', value: c.start || '08:00', required: true },
    { name: 'end', label: 'Termina', type: 'time', value: c.end || '08:55', required: true },
    { name: 'subjectId', label: 'Asignatura', type: 'select', value: c.subjectId, options: subjectOptions('Otra (escribe abajo)') },
    { name: 'label', label: 'Nombre si es otra (tutoría, patio…)', value: c.label },
    { name: 'room', label: 'Aula', value: c.room },
  ], { onDelete: c.id ? () => db.remove(c.id) : null });
  if (r) await db.save({ id: c.id, type: 'class', ...r });
}
function calendar(root) {
  const y = month.getFullYear(), m = month.getMonth();
  const offset = (month.getDay() + 6) % 7, count = new Date(y, m + 1, 0).getDate();
  const all = exams();
  let cells = '<span></span>'.repeat(offset);
  for (let d = 1; d <= count; d++) {
    const date = today(new Date(y, m, d));
    const dots = all.filter(e => e.date === date);
    cells += `<button class="day ${date === today() ? 'now' : ''}" data-day="${date}" title="${esc(dots.map(e => e.title).join(', '))}">${d}<i>${dots.map(e => `<u style="--c:${esc(color(e.subjectId))}"></u>`).join('')}</i></button>`;
  }
  const next = all.filter(e => daysTo(e.date) >= 0), past = all.filter(e => daysTo(e.date) < 0).reverse();
  root.innerHTML = `<div class="row"><h1 class="grow">Calendario</h1><button class="btn" data-addexam>+ Examen o entrega</button></div>
    <section class="card"><div class="row"><button class="icon" data-move="-1">‹</button><h2 class="grow center">${month.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</h2><button class="icon" data-move="1">›</button></div>
      <div class="cal">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<b>${d}</b>`).join('')}${cells}</div></section>
    <section class="card"><ul class="list">${examRows(next) || '<li class="muted">No hay nada próximo.</li>'}</ul>
      ${past.length ? `<details><summary>Pasados (${past.length})</summary><ul class="list">${examRows(past)}</ul></details>` : ''}</section>
    <div class="row"><h2 class="grow">Horario</h2><button class="btn ghost" data-addclass>+ Clase</button></div>
    <div class="week">${DAYS.map((d, i) => `<div><h3>${d}</h3>${db.list('class').filter(c => +c.day === i + 1).sort(bySort('start')).map(c => `<button class="slot" style="--c:${esc(color(c.subjectId))}" data-class="${c.id}"><small>${esc(c.start)}–${esc(c.end)}</small><b>${esc(db.get(c.subjectId)?.name || c.label)}</b><small>${esc(c.room)}</small></button>`).join('')}</div>`).join('')}</div>`;
  bindExams(root);
  on(root, '[data-move]', b => { month = new Date(y, m + +b.dataset.move, 1); calendar(root); });
  on(root, '[data-day]', b => editExam({ date: b.dataset.day }));
  on(root, '[data-addclass]', () => editClass());
  on(root, '[data-class]', b => editClass(db.get(b.dataset.class)));
}

/* ---------- Tarjetas (repaso espaciado, versión simplificada de SM-2) ---------- */
export function schedule(card, grade) { // 0 otra vez, 1 difícil, 2 bien, 3 fácil
  let { interval = 0, ease = 2.5, reps = 0 } = card;
  if (grade === 0) { reps = 0; interval = 0; ease = Math.max(1.3, ease - 0.2); }
  else {
    if (reps === 0) interval = [0, 1, 1, 3][grade];
    else if (reps === 1) interval = [0, 3, 4, 7][grade];
    else interval = Math.round(interval * (grade === 1 ? 1.2 : grade === 2 ? ease : ease * 1.3));
    ease = Math.max(1.3, ease + [0, -0.15, 0, 0.15][grade]); reps++;
  }
  const d = new Date(); d.setDate(d.getDate() + interval);
  return { interval, ease, reps, due: today(d) };
}
async function editCard(c = {}) {
  const r = await form(c.id ? 'Editar tarjeta' : 'Nueva tarjeta', [
    { name: 'subjectId', label: 'Asignatura', type: 'select', value: c.subjectId, options: subjectOptions() },
    { name: 'front', label: 'Pregunta', type: 'textarea', value: c.front, required: true },
    { name: 'back', label: 'Respuesta', type: 'textarea', value: c.back, required: true },
  ], { onDelete: c.id ? () => db.remove(c.id) : null, ok: c.id ? 'Guardar' : 'Añadir' });
  if (r) { await db.save({ id: c.id, type: 'card', due: today(), ...(c.id ? { due: c.due } : {}), ...r }); return r; }
}
let study = null;
function cards(root) {
  if (study) return studyView(root);
  const all = db.list('card');
  const groups = [...subjects(), { id: '', name: 'Sin asignatura', icon: '🗂️', color: '#94a3b8' }]
    .map(s => [s, all.filter(c => (db.get(c.subjectId) ? c.subjectId : '') === s.id)]).filter(g => g[1].length);
  root.innerHTML = `<div class="row"><h1 class="grow">Tarjetas</h1><button class="btn" data-add>+ Tarjeta</button></div>
    ${groups.map(([s, cs]) => { const due = cs.filter(c => c.due <= today()).length; return `<section class="card bar" style="--c:${esc(s.color)}">
      <div class="row"><h2 class="grow">${esc(s.icon)} ${esc(s.name)}</h2><button class="btn" data-study="${s.id}" ${due ? '' : 'disabled'}>Repasar ${due}</button></div>
      <details><summary>${cs.length} ${cs.length === 1 ? 'tarjeta' : 'tarjetas'}</summary><ul class="list">${cs.map(c => `<li><button class="plain grow" data-card="${c.id}">${esc(c.front)}<small>Próximo repaso: ${niceDate(c.due)}</small></button></li>`).join('')}</ul></details></section>`; }).join('') || empty('Crea tarjetas con una pregunta y su respuesta. La app decide cuándo repasar cada una.')}`;
  on(root, '[data-add]', () => editCard());
  on(root, '[data-card]', b => editCard(db.get(b.dataset.card)));
  on(root, '[data-study]', b => {
    const sid = b.dataset.study;
    study = { queue: all.filter(c => (db.get(c.subjectId) ? c.subjectId : '') === sid && c.due <= today()).map(c => c.id).sort(() => Math.random() - .5), shown: false };
    studyView(root);
  });
}
function studyView(root) {
  const c = db.get(study.queue[0]);
  if (!c) {
    if (study.queue.length) { study.queue.shift(); return studyView(root); }
    study = null; toast('¡Repaso terminado!'); return cards(root);
  }
  root.innerHTML = `<div class="row"><span class="grow muted">Quedan ${study.queue.length}</span><button class="btn ghost" data-stop>Salir</button></div>
    <div class="flash" style="--c:${esc(color(c.subjectId))}">${chip(c.subjectId)}<p>${esc(c.front)}</p>${study.shown ? `<hr><p>${esc(c.back)}</p>` : ''}</div>
    <div class="row center wrap">${study.shown ? ['Otra vez', 'Difícil', 'Bien', 'Fácil'].map((t, i) => `<button class="btn big g${i}" data-grade="${i}">${t}</button>`).join('') : '<button class="btn big" data-show>Ver respuesta</button>'}</div>`;
  on(root, '[data-stop]', () => { study = null; cards(root); });
  on(root, '[data-show]', () => { study.shown = true; studyView(root); });
  on(root, '[data-grade]', async b => {
    const g = +b.dataset.grade, id = study.queue.shift();
    if (g === 0) study.queue.push(id);
    study.shown = false;
    await db.save({ id, ...schedule(c, g) });
  });
}

/* ---------- PAU ---------- */
export function pauGrade(bach, exams, specific) {
  if (![bach, ...exams].every(n => Number.isFinite(n) && n >= 0 && n <= 10)) return null;
  const phase = exams.reduce((a, n) => a + n, 0) / exams.length;
  const access = bach * 0.6 + phase * 0.4;
  const passed = phase >= 4 && access >= 5 - 1e-9;
  const extra = specific.filter(([n]) => n >= 5 && n <= 10).map(([n, w]) => n * w).sort((a, b) => b - a).slice(0, 2).reduce((a, n) => a + n, 0);
  return { phase, access, passed, admission: passed ? access + extra : null };
}
const COMMON = ['Castellano', 'Valenciano', 'Lengua extranjera', 'Historia de España o Filosofía', 'Materia obligatoria de modalidad'];
function pau(root) {
  let v; try { v = JSON.parse(localStorage.getItem('pau')) || {}; } catch { v = {}; }
  const num = (name, label) => `<label>${label}<input inputmode="decimal" name="${name}" value="${esc(v[name] ?? '')}" placeholder="0–10"></label>`;
  root.innerHTML = `<h1>PAU 2027 · Comunitat Valenciana</h1>
    <div class="stats">${PAU.map(([n, d, t]) => `<div class="stat"><b>${daysTo(d) >= 0 ? daysTo(d) : '✓'}</b>${n}<small>${t}</small></div>`).join('')}</div>
    <form class="card" id="pauf"><h2>Calculadora de nota</h2>${num('bach', 'Nota media de Bachillerato')}
      <h3>Fase obligatoria</h3>${COMMON.map((n, i) => num('e' + i, n)).join('')}
      <h3>Fase voluntaria (hasta 4; cuentan las 2 mejores)</h3>${[0, 1, 2, 3].map(i => `<div class="row">${num('s' + i, `Asignatura ${i + 1}`)}<label>Pondera<select name="w${i}">${['0.2', '0.1', '0'].map(w => `<option value="${w}" ${v['w' + i] === w ? 'selected' : ''}>${w.replace('.', ',')}</option>`).join('')}</select></label></div>`).join('')}
      <div class="result" id="res"></div><p class="muted">Orientativo. Comprueba en la web de tu universidad cuánto pondera cada asignatura para tu grado.</p></form>`;
  const f = $('#pauf', root);
  const calc = () => {
    const data = Object.fromEntries(new FormData(f));
    try { localStorage.setItem('pau', JSON.stringify(data)); } catch { /* */ }
    const n = k => data[k]?.trim() ? Number(data[k].replace(',', '.')) : NaN;
    const r = pauGrade(n('bach'), COMMON.map((_, i) => n('e' + i)), [0, 1, 2, 3].map(i => [n('s' + i), +data['w' + i]]));
    const t = x => x.toFixed(3).replace('.', ',');
    $('#res', root).innerHTML = !r ? 'Rellena la media y los cinco exámenes (de 0 a 10).'
      : `Fase obligatoria: <b>${t(r.phase)}</b><br>Nota de acceso: <b>${t(r.access)}</b><br>${r.passed ? `Nota de admisión: <b class="big">${t(r.admission)}</b> / 14` : 'No alcanza el mínimo (4 en la fase obligatoria y 5 de acceso).'}`;
  };
  f.oninput = calc; f.onsubmit = e => e.preventDefault(); calc();
}

/* ---------- Dudas ---------- */
const ASK = [
  ['Explícamelo paso a paso', 'Explícame paso a paso {tema}, con un ejemplo sencillo. Al final hazme una pregunta para comprobar si lo he entendido.'],
  ['Dame pistas, no la solución', 'Tengo una duda con un ejercicio sobre {tema}. No me des la solución: dame una pista cada vez y espera mi respuesta. El ejercicio es: '],
  ['Hazme un test', 'Hazme un test de 10 preguntas sobre {tema}, con 4 opciones cada una. Pregúntamelas de una en una y corrígeme explicando los fallos.'],
  ['Pregúntame como en la PAU', 'Ponme una pregunta tipo PAU de la Comunitat Valenciana sobre {tema}. Cuando responda, corrígela y dime qué me falta para mejorar la nota.'],
  ['Corrige mi texto', 'Corrige este texto sobre {tema}. Señala los errores y dime por qué lo son, sin reescribirlo entero: '],
  ['Resumen y esquema', 'Hazme un resumen breve y un esquema sobre {tema} con las ideas que más suelen caer en examen.'],
  ['Tarjetas de repaso', 'Crea 10 tarjetas de pregunta y respuesta corta sobre {tema} para memorizar.'],
];
const doubt = { subject: '', topic: '' };
function doubts(root) {
  root.innerHTML = `<h1>Dudas</h1>
    <div class="grid"><section class="card"><h2>✨ Gemini</h2><p>Para dudas sueltas: explicaciones, ejercicios y correcciones.</p><a class="btn" href="https://gemini.google.com/app" target="_blank" rel="noopener">Abrir Gemini</a></section>
      <section class="card"><h2>📓 NotebookLM</h2><p>Sube tus PDF y pregúntale sobre tus propios apuntes.</p><a class="btn" href="https://notebooklm.google.com" target="_blank" rel="noopener">Abrir NotebookLM</a></section></div>
    <section class="card"><h2>Preguntas preparadas</h2><p class="muted">Di qué estás estudiando, toca una pregunta para copiarla y pégala en Gemini o NotebookLM.</p>
      <div class="row wrap"><label>Asignatura<select id="dsub">${subjectOptions('Cualquiera').map(([k, l]) => `<option value="${esc(k)}" ${k === doubt.subject ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      <label>Tema<input id="dtopic" value="${esc(doubt.topic)}" placeholder="Por ejemplo: el mito de la caverna"></label></div>
      <div class="asks">${ASK.map(([t], i) => `<button class="ask" data-ask="${i}"><b>${t}</b><small></small></button>`).join('')}</div></section>
    <p class="muted">La IA a veces se equivoca: comprueba lo importante con tus apuntes. No escribas datos personales.</p>`;
  const text = i => {
    const s = db.get(doubt.subject)?.name, t = doubt.topic.trim();
    return ASK[i][1].replace('{tema}', () => t && s ? `${t} (${s}, 2º de Bachillerato)` : t || s ? `${t || s} (2º de Bachillerato)` : '[escribe aquí el tema]');
  };
  const paint = () => root.querySelectorAll('[data-ask]').forEach(b => $('small', b).textContent = text(+b.dataset.ask));
  $('#dsub', root).onchange = e => { doubt.subject = e.target.value; paint(); };
  $('#dtopic', root).oninput = e => { doubt.topic = e.target.value; paint(); };
  on(root, '[data-ask]', async b => {
    try { await navigator.clipboard.writeText(text(+b.dataset.ask)); toast('Copiada. Ábrelo arriba y pégala.'); }
    catch { await form('Copia la pregunta', [{ name: 't', label: 'Mantén pulsado para copiar', type: 'textarea', value: text(+b.dataset.ask) }], { ok: 'Listo' }); }
  });
  paint();
}

/* ---------- Tutorial ---------- */
const CHAPTERS = [[3.2, 'Inicio'], [7.4, 'Crear asignaturas'], [15.9, 'Subir apuntes de Canva'], [20.8, 'Abrir un PDF'], [26.6, 'Buscar'], [30.3, 'Pomodoro'], [36.7, 'Exámenes y horario'], [45.7, 'Tarjetas'], [53.9, 'Nota de la PAU']];
function tutorial(root) {
  root.innerHTML = `<h1>Tutorial</h1><p class="muted">Un minuto para conocer la app. Toca un apartado para ir directamente a él.</p>
    <video class="tuto" src="video/tutorial.mp4" poster="video/portada.jpg" controls playsinline muted preload="metadata"></video>
    <p class="muted" id="tutoerr" hidden>No se ha podido cargar el vídeo. Hace falta conexión a internet para verlo.</p>
    <div class="row wrap">${CHAPTERS.map(([s, n]) => `<button class="btn ghost" data-at="${s}">${n}</button>`).join('')}</div>`;
  const v = $('video', root);
  v.onerror = () => { $('#tutoerr', root).hidden = false; };
  on(root, '[data-at]', b => { v.currentTime = +b.dataset.at; v.play().catch(() => {}); v.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
}

/* ---------- Ajustes ---------- */
function settings(root) {
  const last = drive.lastSync();
  root.innerHTML = `<h1>Ajustes</h1>
    <section class="card"><h2>Google Drive</h2>
      <p>${drive.connected() ? `Conectado. Última copia: ${last ? new Date(last).toLocaleString('es-ES') : 'todavía ninguna'}.` : 'Sin conectar. Los datos están solo en este dispositivo.'}</p>
      ${drive.clientId() ? `<div class="row wrap"><button class="btn" data-sync>${drive.connected() ? 'Sincronizar ahora' : 'Conectar con Google'}</button>
        ${drive.connected() ? '<button class="btn ghost" data-offline>Descargar todo en este dispositivo</button><button class="btn ghost" data-out>Desconectar</button>' : ''}</div>`
        : '<p class="muted">Falta configurar el acceso de Google (se hace una sola vez).</p><button class="btn ghost" data-client>Introducir identificador</button>'}</section>
    <section class="card"><h2>Copia de seguridad en archivo</h2><p class="muted">Guarda todo (apuntes incluidos) en un solo archivo.</p>
      <div class="row wrap"><button class="btn" data-export>Descargar copia</button><label class="btn ghost">Restaurar copia<input type="file" accept=".json" hidden id="imp"></label></div></section>
    <section class="card"><h2>Espacio</h2><p id="space" class="muted">Calculando…</p></section>
    <p><a href="privacidad.html" target="_blank" rel="noopener">Política de privacidad</a></p>`;
  on(root, '[data-client]', async () => {
    const r = await form('Acceso de Google', [{ name: 'id', label: 'Identificador de cliente OAuth', required: true }]);
    if (r) { drive.setClientId(r.id); drive.preload(); settings(root); }
  });
  on(root, '[data-sync]', async () => { await doSync(); settings(root); });
  on(root, '[data-out]', () => { drive.signOut(); settings(root); });
  on(root, '[data-offline]', async () => {
    try {
      await drive.signIn();
      const have = new Set(await db.blobKeys());
      const missing = db.list('file').filter(f => f.driveId && !have.has(f.id));
      for (const [i, f] of missing.entries()) { toast(`Descargando ${i + 1} de ${missing.length}`); await db.putBlob(f.id, await drive.download(f.driveId)); }
      toast('Todo disponible sin conexión');
    } catch (e) { console.error(e); toast('No se ha podido descargar todo'); }
  });
  on(root, '[data-export]', exportBackup);
  $('#imp', root).onchange = e => importBackup(e.target.files[0]);
  navigator.storage?.estimate().then(async e => {
    const kept = await navigator.storage.persisted?.();
    const el = $('#space', root);
    if (el) el.textContent = `Usados ${(e.usage / 1048576).toFixed(1)} MB. ${kept ? 'El navegador protege estos datos.' : 'Instala la app y haz copias para no perder nada.'}`;
  });
}
export async function doSync() {
  try { toast('Sincronizando…'); await drive.sync(); toast('Copia en Drive al día'); }
  catch (e) { console.error(e); toast('No se ha podido sincronizar. Inténtalo otra vez.'); }
}
const toDataUrl = b => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ko(r.error); r.readAsDataURL(b); });
export async function exportBackup() {
  const parts = ['{"app":"estudio","records":', JSON.stringify([...db.state.values()]), ',"blobs":{'];
  let first = true, missing = 0;
  for (const f of db.list('file')) {
    if (f.kind === 'link') continue;
    const b = await db.getBlob(f.id);
    if (!b) { missing++; continue; }
    parts.push(`${first ? '' : ','}${JSON.stringify(f.id)}:${JSON.stringify(await toDataUrl(b))}`); first = false;
  }
  parts.push('}}');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(parts, { type: 'application/json' }));
  a.download = `estudio-copia-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  if (missing) toast(`Aviso: ${missing} archivos solo están en Drive y no van en esta copia`);
}
export async function importBackup(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'estudio') throw new Error('No es una copia de Estudio');
    // Restaurar recupera también lo borrado después de hacer la copia.
    const now = Date.now();
    const records = data.records.filter(r => !r.deleted && !db.get(r.id)).map(r => ({ ...r, updated: now, driveId: '', trashed: false }));
    for (const [id, url] of Object.entries(data.blobs || {})) {
      if (/^data:/.test(url)) await db.putBlob(id, await (await fetch(url)).blob());
    }
    await db.merge(records);
    toast(`Copia restaurada: ${records.length} elementos recuperados`);
  } catch (e) { console.error(e); toast('Ese archivo no se puede restaurar'); }
}

export function render(root) {
  const [page = '', a, b] = location.hash.slice(1).split('/');
  delete root.dataset.subject; delete root.dataset.folder;
  if (page !== 'tarjetas') study = null;
  ({ '': home, asignaturas: subjectList, asignatura: r => subjectView(r, a, b), buscar: search, pomodoro: pomodoroView,
    calendario: calendar, tarjetas: cards, pau, dudas: doubts, tutorial, ajustes: settings }[page] || home)(root);
  document.querySelectorAll('#nav a').forEach(l => l.classList.toggle('on', l.hash === '#' + (page === 'asignatura' ? 'asignaturas' : page) || (!page && l.hash === '#')));
}
