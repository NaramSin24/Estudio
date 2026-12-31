import * as db from './db.js';

export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysTo = date => Math.round((new Date(date + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
export const niceDate = date => new Date(date + 'T00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
export const countdown = date => { const n = daysTo(date); return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : n > 0 ? `En ${n} días` : `Hace ${-n} d`; };

export const subjects = (withArchived) => db.list('subject')
  .filter(s => withArchived || !s.archived)
  .sort((a, b) => a.name.localeCompare(b.name, 'es'));
export const color = id => db.get(id)?.color || '#94a3b8';
export const chip = id => { const s = db.get(id); return s ? `<span class="chip" style="--c:${esc(s.color)}">${esc(s.icon)} ${esc(s.name)}</span>` : ''; };
export const subjectOptions = (none = 'Sin asignatura') => [['', none], ...subjects().map(s => [s.id, `${s.icon} ${s.name}`])];

export function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3500);
}

export const safeUrl = u => {
  try { const x = new URL(/^[a-z]+:/i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.href : ''; }
  catch { return ''; }
};

// Formulario en ventana. fields: {name,label,type,value,options,required}
export function form(title, fields, { ok = 'Guardar', onDelete } = {}) {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2>${fields.map(f => {
      const a = `name="${f.name}" ${f.required ? 'required' : ''}`;
      const v = f.value ?? '';
      const input = f.type === 'select'
        ? `<select ${a}>${f.options.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
        : f.type === 'textarea' ? `<textarea ${a} rows="3">${esc(v)}</textarea>`
        : `<input ${a} type="${f.type || 'text'}" value="${esc(v)}">`;
      return `<label>${esc(f.label)}${input}</label>`;
    }).join('')}
    <div class="row end">${onDelete ? '<button type="button" class="btn danger" data-del>Borrar</button><span class="grow"></span>' : ''}
    <button type="button" class="btn ghost" data-cancel>Cancelar</button><button class="btn">${esc(ok)}</button></div></form>`;
    document.body.append(d);
    const end = v => { d.close(); d.remove(); resolve(v); };
    d.querySelector('[data-cancel]').onclick = () => end(null);
    d.oncancel = e => { e.preventDefault(); end(null); };
    d.querySelector('[data-del]')?.addEventListener('click', async () => {
      if (await confirmBox('¿Seguro que quieres borrarlo?')) { end(null); onDelete(); }
    });
    d.querySelector('form').onsubmit = e => {
      e.preventDefault();
      end(Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()])));
    };
    d.showModal();
  });
}
export function confirmBox(text, ok = 'Borrar') {
  return new Promise(resolve => {
    const d = document.createElement('dialog');
    d.innerHTML = `<p>${esc(text)}</p><div class="row end"><button class="btn ghost">Cancelar</button><button class="btn danger">${esc(ok)}</button></div>`;
    document.body.append(d);
    const [no, yes] = d.querySelectorAll('button');
    const end = v => { d.close(); d.remove(); resolve(v); };
    no.onclick = () => end(false); yes.onclick = () => end(true);
    d.oncancel = e => { e.preventDefault(); end(false); };
    d.showModal();
  });
}
