import './style.css';
import { BITS, NAMES, code, createWorld, tick, tritOf } from './core.mjs';

const $ = (id) => document.getElementById(id);
const cv = $('stage'), cx = cv.getContext('2d'), hx = $('history').getContext('2d');
const AX = ['WHO', 'WHERE', 'WHEN'];
const PALETTES = {
  phase: [[92, 200, 192], [230, 180, 85], [180, 140, 255], [28, 36, 52]],
  mono: [[235, 235, 235], [165, 165, 165], [95, 95, 95], [20, 20, 20]],
  contrast: [[230, 60, 60], [240, 220, 60], [50, 120, 240], [10, 10, 10]],
  dusk: [[255, 209, 140], [224, 96, 110], [106, 62, 140], [20, 16, 40]],
  ocean: [[210, 244, 240], [70, 190, 200], [30, 100, 160], [8, 24, 48]],
};
const BASE = { r: 2, moore: false, threshold: [3, 3, 3], back: [0, 0, 0], gate: 0, dir: [1, 1, 1], on: [true, true, true], noise: 0, wall: false };
// назва, опис, зміни правила відносно BASE, початковий стан
const PRESETS = {
  fronts: ['Живі фронти', 'Спіральні фронти між двома доменами. Обертання фону прибрано.', { table: '-++0+-+0+-+-0-+--++---+0--0-0+0+---+--0+-0-0-+---++--+-+-+-+-0+0' }, 'random', true],
  wander: ['Блукальні стрічки', 'Густа мережа вузьких хвиль, що постійно перебудовується.', { table: '-++0+-+0+-+-0-+--++---+0--0-0+00--0+--0+-0-0-+---++--+-+-+-+-0+0' }, 'random', true],
  coast: ['Узбережжя', 'Два великі домени з нерівною рухомою межею.', { table: '-+0+++-0++0+-000+++-+-+0+---000+++-+-++-+00-+0-+++00--0+-000+++0' }, 'random', true],
  islands: ['Острови', 'Замкнені області, межі яких повільно переповзають.', { table: '-+0+++-0++0+-000+++-+-+0+---000+++-+-++-+00-00-++-00--0+-000+++0' }, 'random', true],
  tides: ['Припливи', 'Довгі майже вертикальні фронти йдуть полем.', { table: '-+0++++0++0+-000+++++-+0+---000+++-+-++-+00-00-++-00--0+-000+++0' }, 'random', true],
  boil: ['Кипіння', 'Дрібний шум, усередині якого плавають згустки змін.', { table: '++-000-+--0+--0-+0---0000000+0000+0+0000++0000+00-+00-+--00--00+' }, 'random', true],
  lace: ['Мереживо', 'Квадрат r=1, пороги 2 і 2: фактурні хвилі.', { r: 1, moore: true, threshold: [2, 2, 2], back: [2, 2, 2], dir: [1, 1, 1] }, 'random', true],
  twill: ['Саржа', 'Квадрат r=2, пороги 6 і 7: косі смуги з плетеною фактурою.', { r: 2, moore: true, threshold: [6, 6, 6], back: [7, 7, 7], dir: [1, -1, 1] }, 'random', true],
  spiral: ['Спіралі', 'Ромб r=2, поріг 3: спіральні хвилі приблизно після 300 тактів.', {}],
  vortex: ['Чотири вири', 'Спіралі з чотирьох заданих центрів із почерговим напрямком.', {}, 'vortex'],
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
const GROUPS = [
  ['Довгограючі (знайдені пошуком)', ['fronts', 'wander', 'coast', 'islands', 'tides', 'boil', 'lace', 'twill']],
  ['Хвилі й спіралі', ['spiral', 'vortex', 'wall', 'noisy', 'weave', 'seed']],
  ['Візерунки', ['stripes', 'two', 'maze', 'mixed', 'gate', 'chiral']],
];
const OWN = 'subit-trit-own';
let p = structuredClone(BASE), w, n = 128, img, view = '0', axis = 'all', sel = -1, last = 0, history = [];
// Атрактор: без шуму повтор стану означає цикл. Зміна правила або поля починає відлік знову.
let seen = new Map(), signature = '', attractor = '';
let age = new Uint8Array(n * n).fill(255), undo = [], chosen = '';
// Фон: найчастіший трит кожної осі. Якщо все поле крокує разом, структури видно лише відносно фону.
let bg = [0, 0, 0], drift = [0, 0, 0];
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
  if (attractor && $('autostop').checked) setPlay(false);
}
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;

function counts() {
  let plus = 0, minus = 0;
  for (const d of w.d2) for (let i = 0; i < d.length; i++) { if (d[i] > 0) plus++; else if (d[i] < 0) minus++; }
  return [plus / (3 * n * n), minus / (3 * n * n)];
}
function advance(times) {
  for (let t = 0; t < times; t++) {
    watch(); tick(w, p); history.push(counts()); watch();
    const [a, b, c] = w.d2;
    bg = w.d2.map((d) => { const c = [0, 0, 0]; for (let i = 0; i < d.length; i++) c[d[i] + 1]++; return c.indexOf(Math.max(...c)) - 1; });
    drift = drift.map((v, k) => (v + bg[k] + 4) & 3);
    const [x, y, z] = $('corotate').checked ? bg : [0, 0, 0];
    for (let i = 0; i < n * n; i++) age[i] = a[i] !== x || b[i] !== y || c[i] !== z ? 0 : Math.min(255, age[i] + 1);
  }
  history = history.slice(-600);
  draw();
}

function draw() {
  const d = img.data, [a, b, c] = w.s, pal = PALETTES[$('palette').value];
  const [u, v, z] = $('corotate').checked ? drift : [0, 0, 0];
  for (let i = 0; i < n * n; i++) {
    let rgb;
    if (view === 'all') rgb = [50 + ((a[i] - u) & 3) * 68, 50 + ((b[i] - v) & 3) * 68, 50 + ((c[i] - z) & 3) * 68];
    else if (view === 'move') rgb = [0, 1, 2].map((k) => 90 + w.d2[k][i] * 90);
    else if (view === 'trail') { const f = Math.max(0, 1 - age[i] / +$('trail').value); rgb = [12 + f * 80, 16 + f * 200, 24 + f * 190]; }
    else rgb = pal[(w.s[+view][i] - [u, v, z][+view]) & 3];
    d.set(rgb, i * 4); d[i * 4 + 3] = 255;
  }
  if (sel >= 0) d.set([255, 255, 255, 255], sel * 4);
  cx.putImageData(img, 0, 0);
  const present = new Set();
  for (let i = 0; i < n * n; i++) present.add(a[i] * 16 + b[i] * 4 + c[i]);
  const [plus, minus] = counts().map((v) => Math.round(100 * v));
  $('status').textContent = `Такт ${w.t} · трити: + ${plus}%, − ${minus}%, 0 ${100 - plus - minus}% · станів SUBIT-64 на полі: ${present.size}${$('corotate').checked && bg.some(Boolean) ? ` · фон: ${bg.map((v) => SIGN[v]).join('')}` : ''}${attractor}`;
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
      : view === 'trail' ? 'Яскраве: клітина щойно змінилася; темне: давно нерухома'
        : PALETTES[$('palette').value].map((c, q) => sw(c, `${BITS[q]} ${NAMES[+view][q]}`)).join('');
}

const SLIDERS = [['radius', 'r'], ['threshold', 'threshold'], ['back2', 'back'], ['gate', 'gate'], ['noise', 'noise']];
function sync() {
  const k = axis === 'all' ? 0 : +axis;
  $('mode').value = p.table ? 'table' : 'threshold';
  $('threshold-rule').hidden = !!p.table;
  $('table-rule').hidden = !p.table;
  if (p.table) drawTable();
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

const SIGN = { '-1': '−', 0: '0', 1: '+' };
const tableString = (t) => t.map((v) => '-0+'[v + 1]).join('');
const parseTable = (v) => (typeof v === 'string' && /^[-0+]{64}$/.test(v) ? [...v].map((c) => '-0+'.indexOf(c) - 1) : null);
// Таблиця визначена для квадрата r=1 і прямої орієнтації циклів (формат дослідів).
const tableRule = (table) => ({ ...structuredClone(BASE), r: 1, moore: true, table });
const randomTable = () => Array.from({ length: 64 }, () => (Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? 1 : -1));
function drawTable() {
  $('table-grid').replaceChildren(...[0, 1, 2, 3].map((d) => {
    const block = document.createElement('div'); block.className = 'tblock';
    const title = document.createElement('p'); title.textContent = `d = ${d}`; block.append(title);
    for (let k = d * 16; k < d * 16 + 16; k++) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.i = k; b.dataset.v = p.table[k]; b.textContent = SIGN[p.table[k]];
      b.setAttribute('aria-label', `d ${d}, попереду група ${(k >> 2) & 3}, позаду група ${k & 3}: ${SIGN[p.table[k]]}`);
      block.append(b);
    }
    return block;
  }));
  $('table-code').value = tableString(p.table);
}
function setTable(table, keep = true) {
  if (keep && p.table) { undo.push(p.table); undo = undo.slice(-50); }
  p = { ...p, table }; sync(); mark('');
}
function mark(id) {
  chosen = id;
  for (const b of $('presets').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.p === id);
}

function reset() {
  n = +$('size').value; cv.width = cv.height = n; img = cx.createImageData(n, n);
  w = createWorld(n, Number($('seed').value) || 99, $('init').value);
  sel = -1; history = []; bg = [0, 0, 0]; drift = [0, 0, 0]; age = new Uint8Array(n * n).fill(255); signature = ''; attractor = ''; $('cell').textContent = 'Торкніться клітини на полі.'; draw();
}
const setPlay = (v) => { playing = v; $('play').textContent = v ? '❚❚ Пауза' : '▶ Пуск'; };

// Налаштування в адресі: тільки відомі поля в дозволених межах.
const SELECTS = ['size', 'init', 'seed', 'speed', 'palette', 'trail', 'brush'];
function toHash() {
  return '#' + encodeURIComponent(JSON.stringify({ p: p.table ? { ...p, table: tableString(p.table) } : p, view, corotate: $('corotate').checked, ui: Object.fromEntries(SELECTS.map((id) => [id, $(id).value])) }));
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
    const table = parseTable(q.table);
    if (table) p = { ...tableRule(table), noise: p.noise, on: p.on, wall: p.wall };
    for (const id of SELECTS) if (h.ui && h.ui[id] !== undefined) {
      const el = $(id), v = String(h.ui[id]);
      if (el.tagName !== 'SELECT' || [...el.options].some((o) => o.value === v)) el.value = v;
    }
    if (['all', '0', '1', '2', 'move', 'trail'].includes(h.view)) view = h.view;
    $('corotate').checked = h.corotate === true;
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
$('skip1000').onclick = () => advance(1000);
$('reseed').onclick = () => { $('seed').value = 1 + ((Math.random() * 100000) | 0); reset(); };
$('tabs').onclick = (e) => {
  const t = e.target.dataset.t;
  if (!t) return;
  for (const b of $('tabs').children) { b.setAttribute('aria-selected', b.dataset.t === t); $(`tab-${b.dataset.t}`).hidden = b.dataset.t !== t; }
};
$('mode').onchange = (e) => {
  if (e.target.value === 'table') p = { ...tableRule(randomTable()), noise: p.noise, on: p.on, wall: p.wall };
  else delete p.table;
  undo = []; sync(); reset(); mark('');
};
$('table-grid').onclick = (e) => {
  const i = e.target.dataset.i;
  if (i === undefined) return;
  const table = p.table.slice(); table[i] = ((table[i] + 2) % 3) - 1; setTable(table);
  $('table-grid').querySelector(`[data-i="${i}"]`).focus();
};
$('mutate').onclick = () => {
  const table = p.table.slice(), picked = new Set();
  while (picked.size < +$('mutate-k').value) picked.add((Math.random() * 64) | 0);
  for (const i of picked) table[i] = ((table[i] + 1 + 1 + ((Math.random() * 2) | 0)) % 3) - 1;
  setTable(table);
};
$('undo').onclick = () => { if (undo.length) setTable(undo.pop(), false); };
$('table-random').onclick = () => { setTable(randomTable()); reset(); };
$('table-code').onchange = (e) => {
  const table = parseTable(e.target.value.trim().replaceAll('−', '-'));
  if (table) setTable(table); else { e.target.value = tableString(p.table); }
};
$('corotate').onchange = () => { age.fill(255); draw(); };
$('trail').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; draw(); };
$('brush').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; };
$('reset').onclick = reset;
for (const id of ['seed', 'size', 'init']) $(id).onchange = reset;
for (const [title, ids] of GROUPS) {
  const h = document.createElement('h2'); h.textContent = title;
  const box = document.createElement('div'); box.className = 'cards';
  for (const id of ids) {
    const [name, note] = PRESETS[id];
    const el = document.createElement('button'); el.type = 'button'; el.dataset.p = id; el.setAttribute('aria-pressed', 'false');
    const head = document.createElement('b'), text = document.createElement('span'); head.textContent = name; text.textContent = note;
    el.append(head, text); box.append(el);
  }
  $('presets').append(h, box);
}
function apply(id) {
  const [, note, change, init = 'random', corotate = false] = PRESETS[id];
  $('corotate').checked = corotate;
  p = change.table ? tableRule(parseTable(change.table)) : structuredClone({ ...BASE, ...change });
  undo = []; $('init').value = init; $('seed').value = 99; $('preset-note').textContent = note; sync(); reset(); mark(id); setPlay(playing);
}
$('presets').onclick = (e) => {
  const id = e.target.closest('button')?.dataset.p;
  if (PRESETS[id]) apply(id);
};
$('random').onclick = () => {
  const int = (lo, hi) => lo + ((Math.random() * (hi - lo + 1)) | 0);
  const r = int(1, 3), moore = Math.random() < 0.5, size = moore ? (2 * r + 1) ** 2 - 1 : 2 * r * (r + 1);
  const t = int(1, Math.max(2, Math.round(size / 4))), back = Math.random() < 0.3 ? int(t, Math.min(15, t + 4)) : 0;
  p = { ...structuredClone(BASE), r, moore, threshold: [t, t, t].map((v) => Math.min(15, v)), back: [back, back, back] };
  $('preset-note').textContent = `Випадкове правило: ${moore ? 'квадрат' : 'ромб'} r=${r}, пороги ${p.threshold[0]} і ${back}.`;
  sync(); reset(); mark('');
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
    const k = view === 'all' || view === 'move' || view === 'trail' ? [0, 1, 2] : [+view];
    const R = +$('brush').value;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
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
for (const id of ['speed', 'trail', 'brush']) $(id).nextElementSibling.textContent = $(id).value;
requestAnimationFrame(function loop(ts) {
  if (playing && !document.hidden && ts - last >= 1000 / +$('speed').value) { last = ts; advance(1); }
  requestAnimationFrame(loop);
});
// У вбудованому режимі шапка зайва; при закритті модуля зупиняємося.
if (window.parent !== window) document.querySelector('body > header').hidden = true;
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'mod-close') setPlay(false); });
