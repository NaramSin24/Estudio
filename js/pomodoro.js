import * as db from './db.js';
import { today, toast } from './ui.js';

const DEF = { focus: 25, short: 5, long: 15, every: 4, sound: true };
const read = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return { ...d }; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } };

export const config = read('pomoConfig', DEF);
// Se guarda la hora de fin, así no se desajusta si la pestaña está en segundo plano.
export const s = read('pomo', { mode: 'focus', end: 0, left: 0, count: 0, subjectId: '' });
export const NAMES = { focus: 'Concentración', short: 'Descanso', long: 'Descanso largo' };
let audio, lock;

export const total = () => config[s.mode] * 60000;
export const running = () => !!s.end;
export const left = () => s.end ? Math.max(0, s.end - Date.now()) : s.left || total();
export const clock = () => { const n = Math.ceil(left() / 1000); return `${String(n / 60 | 0).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
const persist = () => write('pomo', s);

export function setConfig(c) { Object.assign(config, c); write('pomoConfig', config); if (!s.end) s.left = 0; persist(); paint(); }
export function setMode(mode) { s.mode = mode; s.end = 0; s.left = 0; persist(); paint(); }
export function setSubject(id) { s.subjectId = id; persist(); }

export function toggle(subjectId) {
  if (s.end) { s.left = left(); s.end = 0; release(); }
  else {
    if (subjectId !== undefined && subjectId && !s.left) s.subjectId = subjectId;
    try { audio ||= new AudioContext(); audio.resume(); } catch { /* */ }
    s.end = Date.now() + left(); s.left = 0;
    keepAwake();
  }
  persist(); paint();
}
export function reset() { s.end = 0; s.left = 0; release(); persist(); paint(); }

async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* */ } }
function release() { lock?.release(); lock = null; }

function chime() {
  if (!config.sound || !audio) return;
  [660, 880, 990].forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .25;
    o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .5);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5);
  });
}

async function finish() {
  const was = s.mode, endedAt = s.end;
  s.end = 0; s.left = 0;
  if (was === 'focus') { s.count++; s.mode = s.count % config.every ? 'short' : 'long'; }
  else s.mode = 'focus';
  persist(); release(); chime();
  if (was === 'focus') await db.save({ type: 'session', date: today(new Date(endedAt)), minutes: config.focus, subjectId: s.subjectId });
  const msg = was === 'focus' ? '¡Bien hecho! Toca descansar.' : 'Fin del descanso. A por otra.';
  toast(msg);
  try { if (document.hidden && Notification.permission === 'granted') new Notification('Apuntes', { body: msg }); } catch { /* */ }
}

export function paint() {
  document.querySelectorAll('[data-clock]').forEach(e => e.textContent = clock());
  document.querySelectorAll('[data-run]').forEach(e => e.textContent = s.end ? 'Pausar' : 'Empezar');
  document.querySelectorAll('[data-mode]').forEach(e => e.classList.toggle('on', e.dataset.mode === s.mode));
  const ring = document.querySelector('.ring');
  if (ring) ring.style.setProperty('--p', 100 - left() / total() * 100);
  document.title = s.end ? `${clock()} · ${NAMES[s.mode]}` : 'Apuntes';
}

export function start() {
  setInterval(() => { if (s.end && Date.now() >= s.end) finish().then(paint); else if (s.end) paint(); }, 500);
}
