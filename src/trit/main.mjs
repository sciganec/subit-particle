import './style.css';
import { BITS, NAMES, code, createWorld, tick, tritOf } from './core.mjs';

const $ = (id) => document.getElementById(id);
const cv = $('stage'), cx = cv.getContext('2d'), hx = $('history').getContext('2d');
const AX = ['WHO', 'WHERE', 'WHEN'];
const PALETTES = {
  phase: [[92, 200, 192], [230, 180, 85], [180, 140, 255], [28, 36, 52]],
  mono: [[235, 235, 235], [165, 165, 165], [95, 95, 95], [20, 20, 20]],
  contrast: [[230, 60, 60], [240, 220, 60], [50, 120, 240], [10, 10, 10]],
};
const BASE = { r: 2, moore: false, threshold: [3, 3, 3], back: [0, 0, 0], gate: 0, dir: [1, 1, 1], on: [true, true, true], noise: 0, wall: false };
// назва, опис, зміни правила відносно BASE, початковий стан
const PRESETS = {
  spiral: ['Спіралі', 'Ромб r=2, поріг 3: спіральні хвилі приблизно після 300 тактів.', {}],
  wall: ['Вир у стінах', 'Ті самі спіралі, але краї не замкнені.', { wall: true }],
  noisy: ['Спіралі з шумом', 'Шум 0,5 %: вири народжуються й зникають.', { noise: 0.005 }],
  seed: ['Зерно', 'Випадковий центр на однорідному полі розходиться квадратними хвилями.', { r: 1, moore: true, threshold: [1, 1, 1] }, 'seed'],
  stripes: ['Смуги', 'Біжучі смуги з тремтячими краями.', { noise: 0.01 }, 'stripes'],
  two: ['Два напрямки', 'Кроки вперед і назад: великі плями з дрібним візерунком.', { moore: true, threshold: [5, 5, 5], back: [7, 7, 7] }],
  weave: ['Візерунчасті вири', 'Низький поріг назад: спіралі з фактурою.', { back: [4, 4, 4] }],
  maze: ['Лабіринт', 'Ближні сусіди, кроки в обидва боки.', { r: 1, moore: true, back: [3, 3, 3] }],
  mixed: ['Осі по-різному', 'Пороги 3, 5, 1: порівняйте вигляд WHO, WHERE і WHEN.', { threshold: [3, 5, 1] }],
  gate: ['Звʼязок осей', 'Одна вісь підвищує поріг наступної: рух майже згасає.', { gate: 1 }],
  chiral: ['Хіральність', 'Орієнтація осей обернена.', { dir: [-1, 1, -1] }],
};
const OWN = 'subit-trit-own';
let p = structuredClone(BASE), w, n = 128, img, view = '0', axis = 'all', sel = -1, last = 0, history = [];
// Атрактор: без шуму повтор стану означає цикл. Зміна правила або поля починає відлік знову.
let seen = new Map(), signature = '', attractor = '';
function watch() {
  const now = JSON.stringify(p);
  if (now !== signature) { signature = now; seen = new Map(); attractor = ''; }
  if (p.noise > 0 || attractor) return;
  let a = 0x811c9dc5, b = 0x1000193;
  for (const s of w.s) for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s[i], 16777619); b = Math.imul(b ^ (s[i] + 7), 2246822519); }
  const key = `${a >>> 0}.${b >>> 0}`, first = seen.get(key);
  if (first === w.t) return;
  if (first !== undefined) { const period = w.t - first; attractor = period === 1 ? ` · нерухома точка з такту ${first}` : ` · цикл із періодом ${period} з такту ${first}`; }
  else if (seen.size < 20000) seen.set(key, w.t);
}
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;

function counts() {
  let plus = 0, minus = 0;
  for (const d of w.d2) for (let i = 0; i < d.length; i++) { if (d[i] > 0) plus++; else if (d[i] < 0) minus++; }
  return [plus / (3 * n * n), minus / (3 * n * n)];
}
function advance(times) {
  for (let t = 0; t < times; t++) { watch(); tick(w, p); history.push(counts()); watch(); }
  history = history.slice(-600);
  draw();
}

function draw() {
  const d = img.data, [a, b, c] = w.s, pal = PALETTES[$('palette').value];
  for (let i = 0; i < n * n; i++) {
    let rgb;
    if (view === 'all') rgb = [50 + a[i] * 68, 50 + b[i] * 68, 50 + c[i] * 68];
    else if (view === 'move') rgb = [0, 1, 2].map((k) => 90 + w.d2[k][i] * 90);
    else rgb = pal[w.s[+view][i]];
    d.set(rgb, i * 4); d[i * 4 + 3] = 255;
  }
  if (sel >= 0) d.set([255, 255, 255, 255], sel * 4);
  cx.putImageData(img, 0, 0);
  const present = new Set();
  for (let i = 0; i < n * n; i++) present.add(a[i] * 16 + b[i] * 4 + c[i]);
  const [plus, minus] = counts().map((v) => Math.round(100 * v));
  $('status').textContent = `Такт ${w.t} · трити: + ${plus}%, − ${minus}%, 0 ${100 - plus - minus}% · станів SUBIT-64 на полі: ${present.size}${attractor}`;
  hx.clearRect(0, 0, 600, 60);
  for (const [k, color] of [[0, '#5cc8c0'], [1, '#e6b455']]) {
    hx.strokeStyle = color; hx.beginPath();
    history.forEach((h, x) => hx[x ? 'lineTo' : 'moveTo'](x, 58 - h[k] * 56));
    hx.stroke();
  }
  drawCell();
}

function drawCell() {
  if (sel < 0) return;
  const x = tritOf(w, sel), t = (v) => v.map((d) => ['−', '0', '+'][d + 1]).join('');
  const s = (v) => `${code(v)}  ${v.map((q, k) => NAMES[k][q]).join(' / ')}`;
  $('cell').textContent = w.t < 2 ? `A  ${s(x.B)}\nПотрібно два такти.`
    : `A  ${s(x.A)}\nT1 ${t(x.T1)}\nM  ${s(x.M)}\nT2 ${t(x.T2)}\nB  ${s(x.B)}\nЗапис: ${code(x.A)}|${t(x.T1)}|${t(x.T2)}\nДвоходових маршрутів з A в B: ${x.routes} із 729`;
}

function legend() {
  const sw = (c, l) => `<span><i style="background:rgb(${c})"></i>${l}</span>`;
  $('legend').innerHTML = view === 'all' ? 'Червоний = WHO, зелений = WHERE, синій = WHEN (яскравість = позиція в циклі)'
    : view === 'move' ? 'Канали R/G/B = трити WHO/WHERE/WHEN: темний −, середній 0, яскравий +'
      : PALETTES[$('palette').value].map((c, q) => sw(c, `${BITS[q]} ${NAMES[+view][q]}`)).join('');
}

const SLIDERS = [['radius', 'r'], ['threshold', 'threshold'], ['back2', 'back'], ['gate', 'gate'], ['noise', 'noise']];
function sync() {
  const k = axis === 'all' ? 0 : +axis;
  $('moore').value = p.moore ? '1' : '0';
  $('wall').value = p.wall ? '1' : '0';
  for (const [id, key] of SLIDERS) {
    let v = Array.isArray(p[key]) ? p[key][k] : p[key];
    if (key === 'noise') v = +(v * 100).toFixed(1);
    $(id).value = v;
    const differ = axis === 'all' && Array.isArray(p[key]) && new Set(p[key]).size > 1;
    $(id).nextElementSibling.textContent = differ ? 'різні' : v;
  }
  for (const b of $('dirs').querySelectorAll('button')) b.textContent = `${AX[b.dataset.k]} ${p.dir[b.dataset.k] > 0 ? '+' : '−'}`;
  for (const b of $('ons').querySelectorAll('button')) { b.textContent = `${AX[b.dataset.k]} ${p.on[b.dataset.k] ? '▶' : '■'}`; b.setAttribute('aria-pressed', p.on[b.dataset.k]); }
}

function reset() {
  n = +$('size').value; cv.width = cv.height = n; img = cx.createImageData(n, n);
  w = createWorld(n, Number($('seed').value) || 99, $('init').value);
  sel = -1; history = []; signature = ''; attractor = ''; $('cell').textContent = 'Торкніться клітини на полі.'; draw();
}
const setPlay = (v) => { playing = v; $('play').textContent = v ? '❚❚ Пауза' : '▶ Пуск'; };

// Налаштування в адресі: тільки відомі поля в дозволених межах.
const SELECTS = ['size', 'init', 'seed', 'speed', 'palette'];
function toHash() {
  return '#' + encodeURIComponent(JSON.stringify({ p, view, ui: Object.fromEntries(SELECTS.map((id) => [id, $(id).value])) }));
}
function fromHash(hash = location.hash) {
  if (hash.length < 2) return;
  try {
    const h = JSON.parse(decodeURIComponent(hash.slice(1)));
    const num = (v, lo, hi, def) => (Number.isFinite(v) && v >= lo && v <= hi ? v : def);
    const three = (v, f, def) => (Array.isArray(v) && v.length === 3 ? v.map((x, i) => f(x, def[i])) : def);
    const q = h.p || {};
    p = {
      r: Math.round(num(q.r, 1, 3, BASE.r)), moore: !!q.moore, wall: !!q.wall,
      threshold: three(q.threshold, (x, d) => Math.round(num(x, 1, 15, d)), BASE.threshold),
      back: three(q.back, (x, d) => Math.round(num(x, 0, 15, d)), BASE.back),
      gate: Math.round(num(q.gate, 0, 6, 0)), noise: num(q.noise, 0, 0.05, 0),
      dir: three(q.dir, (x) => (x < 0 ? -1 : 1), BASE.dir), on: three(q.on, (x) => !!x, BASE.on),
    };
    for (const id of SELECTS) if (h.ui && h.ui[id] !== undefined) {
      const el = $(id), v = String(h.ui[id]);
      if (el.tagName !== 'SELECT' || [...el.options].some((o) => o.value === v)) el.value = v;
    }
    if (['all', '0', '1', '2', 'move'].includes(h.view)) view = h.view;
  } catch { /* зіпсоване посилання: лишаються типові значення */ }
}

function setView(v) {
  view = v;
  for (const b of $('view').children) b.setAttribute('aria-pressed', b.dataset.v === v);
  legend();
}

$('play').onclick = () => setPlay(!playing);
$('step').onclick = () => { setPlay(false); advance(1); };
$('skip').onclick = () => advance(100);
$('reset').onclick = reset;
for (const id of ['seed', 'size', 'init']) $(id).onchange = reset;
for (const [id, [name]] of Object.entries(PRESETS)) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.p = id; b.textContent = name; $('presets').append(b);
}
$('presets').onclick = (e) => {
  const preset = PRESETS[e.target.dataset.p];
  if (!preset) return;
  const [, note, change, init = 'random'] = preset;
  p = structuredClone({ ...BASE, ...change }); $('init').value = init; $('preset-note').textContent = note; sync(); reset();
};
$('random').onclick = () => {
  const int = (lo, hi) => lo + ((Math.random() * (hi - lo + 1)) | 0);
  const r = int(1, 3), moore = Math.random() < 0.5, size = moore ? (2 * r + 1) ** 2 - 1 : 2 * r * (r + 1);
  const t = int(1, Math.max(2, Math.round(size / 4))), back = Math.random() < 0.3 ? int(t, Math.min(15, t + 4)) : 0;
  p = { ...structuredClone(BASE), r, moore, threshold: [t, t, t].map((v) => Math.min(15, v)), back: [back, back, back] };
  $('preset-note').textContent = `Випадкове правило: ${moore ? 'квадрат' : 'ромб'} r=${r}, пороги ${p.threshold[0]} і ${back}.`;
  sync(); reset();
};
const storage = (value) => {
  try { if (value) localStorage.setItem(OWN, value); return localStorage.getItem(OWN); } catch { return null; }
};
$('save').onclick = () => { $('preset-note').textContent = storage(toHash()) ? 'Збережено в цьому браузері.' : 'Браузер не дозволяє зберегти.'; };
$('load').onclick = () => {
  const saved = storage();
  if (!saved) { $('preset-note').textContent = 'Ще нічого не збережено.'; return; }
  fromHash(saved); setView(view); sync(); reset(); $('preset-note').textContent = 'Відновлено збережені налаштування.';
};
$('view').onclick = (e) => { if (e.target.dataset.v) { setView(e.target.dataset.v); draw(); } };
$('moore').onchange = (e) => { p.moore = e.target.value === '1'; };
$('wall').onchange = (e) => { p.wall = e.target.value === '1'; };
$('axis').onchange = (e) => { axis = e.target.value; sync(); };
$('palette').onchange = () => { legend(); draw(); };
$('speed').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; };
for (const [id, key] of SLIDERS) $(id).oninput = (e) => {
  const v = key === 'noise' ? +e.target.value / 100 : +e.target.value;
  if (!Array.isArray(p[key])) p[key] = v;
  else if (axis === 'all') p[key] = [v, v, v];
  else p[key][+axis] = v;
  sync();
};
for (const [id, key] of [['dirs', 'dir'], ['ons', 'on']]) $(id).onclick = (e) => {
  const k = e.target.dataset.k;
  if (k === undefined) return;
  p[key][k] = key === 'dir' ? -p[key][k] : !p[key][k]; sync();
};
cv.onclick = (e) => {
  const r = cv.getBoundingClientRect(), pos = (v, len) => Math.max(0, Math.min(n - 1, Math.floor((v / len) * n)));
  const x = pos(e.clientX - r.left, r.width), y = pos(e.clientY - r.top, r.height), tool = $('tool').value;
  if (tool === 'inspect') sel = y * n + x;
  else {
    const k = view === 'all' || view === 'move' ? [0, 1, 2] : [+view];
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const i = ((y + dy + n) % n) * n + ((x + dx + n) % n);
      for (const a of k) w.s[a][i] = tool === 'noise' ? (Math.random() * 4) | 0 : +tool;
    }
    signature = '';
    // після ручної зміни історія переходів цих клітин уже не відповідає стану
    sel = -1; $('cell').textContent = 'Торкніться клітини на полі.';
  }
  draw();
};
$('link').onclick = async () => {
  window.history.replaceState(null, '', toHash());
  const url = new URL('trit.html' + toHash(), location.href).href;
  try { await navigator.clipboard.writeText(url); $('link').textContent = 'Скопійовано'; } catch { $('link').textContent = 'Посилання в адресному рядку'; }
  setTimeout(() => { $('link').textContent = 'Копіювати посилання на налаштування'; }, 2000);
};
$('png').onclick = () => {
  const big = document.createElement('canvas'); big.width = big.height = n * 6;
  const b = big.getContext('2d'); b.imageSmoothingEnabled = false; b.drawImage(cv, 0, 0, big.width, big.height);
  const a = document.createElement('a'); a.href = big.toDataURL('image/png'); a.download = `subit-trit-${w.t}.png`; a.click();
};

fromHash(); setView(view); sync(); reset(); setPlay(playing);
requestAnimationFrame(function loop(ts) {
  if (playing && !document.hidden && ts - last >= 1000 / +$('speed').value) { last = ts; advance(1); }
  requestAnimationFrame(loop);
});
$('speed').nextElementSibling.textContent = $('speed').value;
// У вбудованому режимі шапка зайва; при закритті модуля зупиняємося.
if (window.parent !== window) document.querySelector('body > header').hidden = true;
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'mod-close') setPlay(false); });
