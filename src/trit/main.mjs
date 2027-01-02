import './style.css';
import { BITS, NAMES, code, createCycle, createWorld, cycleIndex, tick, tritOf } from './core.mjs';
import { PALETTES, effectiveRate, foldMap, piece, leadMap, lightMap, poster, wheel } from './look.mjs';
import { SIZE, TICKS, ruleOf } from './evolve.mjs';
import { ambient, notes } from './sound.mjs';
import { HEX_RULES, createHex, pixelMap, tickHex } from './hex.mjs';
import { tiles, circleTick, circleMap, circlePaint } from './circle.mjs';
import { SCHOOL, fishFrame, schoolTick, cubeMap, spiralFrame, spiralMap } from './illusion.mjs';
import { SYMBOLS, chart, stl } from './craft.mjs';
import { MANDALA, mirrored } from './art.mjs';
import { hourPalette, loopPlan } from './loop.mjs';
import { WORD_LOOK, fromWord, normalWord } from './ornament.mjs';
import { BASE, BEAUTY, GROUPS, KALEIDO, PRESETS } from './presets.mjs';
const THUMBS = import.meta.glob('./thumbs/*.png', { eager: true, query: '?url', import: 'default' });

const $ = (id) => document.getElementById(id);
const cv = $('stage'), cx = cv.getContext('2d'), hx = $('history').getContext('2d');
const AX = ['WHO', 'WHERE', 'WHEN'];
const OWN = 'subit-trit-own', LIST = 'subit-trit-saved';
const ORDER = GROUPS.flatMap((g) => g[1]);
let editAxis = 0;
// target: кольори поточного такту; shown: те, що на екрані (плавно наздоганяє target).
let target, shown, settle = 0, before = 0, dissolve = 0;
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
function advance(times, paint = true) {
  for (let t = 0; t < times; t++) {
    watch(); tick(w, p); history.push(counts()); watch();
    const [a, b, c] = w.d2;
    bg = w.d2.map((d) => { const c = [0, 0, 0]; for (let i = 0; i < d.length; i++) c[d[i] + 1]++; return c.indexOf(Math.max(...c)) - 1; });
    drift = drift.map((v, k) => (v + bg[k] + 4) & 3);
    const [x, y, z] = $('corotate').checked ? bg : [0, 0, 0];
    for (let i = 0; i < n * n; i++) age[i] = a[i] !== x || b[i] !== y || c[i] !== z ? 0 : Math.min(255, age[i] + 1);
  }
  history = history.slice(-600);
  if (paint) draw(true);
}

const shaded = () => ($('relief').checked || $('lead').checked) && ['0', '1', '2'].includes(view);
const rate = () => effectiveRate(+$('speed').value, $('palette').value, view, $('limit').checked, shaded());
// калейдоскоп: яка клітина поля видна в кожній клітині екрана
let folded = { key: '', map: null };
function mirrorMap() {
  const folds = +$('fold').value, key = `${n}:${folds}`;
  if (folds === 1) return null;
  if (folded.key !== key) folded = { key, map: foldMap(n, folds) };
  return folded.map;
}
// фаза клітини в поточному вигляді (довгий цикл спільний для всіх трьох)
const phaseAt = (i) => (p.cycle ? cycleIndex(w.s[0][i], w.s[1][i]) % p.cycle : w.s[+view][i]);
function shade(d) {
  const phases = Uint8Array.from({ length: n * n }, (_, i) => phaseAt(i)), L = p.cycle || 4;
  for (const [on, map] of [['relief', lightMap], ['lead', leadMap]]) {
    if (!$(on).checked) continue;
    const light = map(phases, n, L, p.wall);
    for (let i = 0; i < light.length; i++) { d[i * 4] *= light[i]; d[i * 4 + 1] *= light[i]; d[i * 4 + 2] *= light[i]; }
  }
}
function fadeTime() {
  if (dissolve > performance.now()) return 700;
  const mode = $('fade').value, step = 1000 / Math.min(rate(), 30);
  return mode === 'sharp' ? 0 : mode === 'glow' ? Math.max(250, 1.5 * step) : 0.45 * step;
}
function blend(dt) {
  const tau = fadeTime(), done = !tau || settle > 6 * tau, k = done ? 1 : 1 - Math.exp(-dt / tau);
  if (done && settle < 0) return;
  settle = done ? -Infinity : settle + dt;
  const d = img.data;
  for (let i = 0; i < d.length; i++) d[i] = shown[i] += (target[i] - shown[i]) * k;
  cx.putImageData(img, 0, 0);
}
function snap() { shown.set(target); img.data.set(target); cx.putImageData(img, 0, 0); settle = -Infinity; }

// soft: перехід плавний; інакше кадр зʼявляється одразу (дії користувача).
function draw(soft = false) {
  const d = target, [a, b, c] = w.s, pal = PALETTES[$('palette').value];
  const [u, v, z] = $('corotate').checked ? drift : [0, 0, 0];
  const ring = p.cycle && ['0', '1', '2'].includes(view) ? wheel(pal, p.cycle) : null;
  for (let i = 0; i < n * n; i++) {
    let rgb;
    if (ring) rgb = ring[cycleIndex(a[i], b[i]) % p.cycle];
    else if (view === 'all') rgb = [50 + ((a[i] - u) & 3) * 68, 50 + ((b[i] - v) & 3) * 68, 50 + ((c[i] - z) & 3) * 68];
    else if (view === 'move') rgb = [0, 1, 2].map((k) => 90 + w.d2[k][i] * 90);
    else if (view === 'trail') { const f = Math.max(0, 1 - age[i] / +$('trail').value); rgb = [12 + f * 80, 16 + f * 200, 24 + f * 190]; }
    else rgb = pal[(w.s[+view][i] - [u, v, z][+view]) & 3];
    d.set(rgb, i * 4); d[i * 4 + 3] = 255;
  }
  if (shaded()) shade(d);
  if (sel >= 0) d.set([255, 255, 255, 255], sel * 4);
  const map = mirrorMap();
  if (map) {
    const pixels = new Uint32Array(d.buffer), plain = pixels.slice();
    for (let i = 0; i < pixels.length; i++) pixels[i] = plain[map[i]];
  }
  if (soft && fadeTime()) settle = 0; else snap();
  const present = new Set();
  for (let i = 0; i < n * n; i++) present.add(a[i] * 16 + b[i] * 4 + c[i]);
  const [plus, minus] = counts().map((v) => Math.round(100 * v));
  $('status').textContent = `Такт ${w.t} · трити: + ${plus}%, − ${minus}%, 0 ${100 - plus - minus}% · станів SUBIT-64 на полі: ${present.size}${$('corotate').checked && bg.some(Boolean) ? ` · фон: ${bg.map((v) => SIGN[v]).join('')}` : ''}${attractor}${rate() < +$('speed').value ? ` · ${rate()} тактів/с: захист від блимання` : ''}`;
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
        : p.cycle ? `${p.cycle} фаз по колу: ${wheel(PALETTES[$('palette').value], p.cycle).map((c) => sw(c, '')).join('')}`
        : PALETTES[$('palette').value].map((c, q) => sw(c, `${BITS[q]} ${NAMES[+view][q]}`)).join('');
}

const SLIDERS = [['radius', 'r'], ['threshold', 'threshold'], ['back2', 'back'], ['gate', 'gate'], ['noise', 'noise']];
function sync() {
  const k = axis === 'all' ? 0 : +axis;
  $('mode').value = isTable() ? 'table' : p.gen ? 'gen' : p.cycle ? 'cycle' : 'threshold';
  $('threshold-rule').hidden = $('mode').value !== 'threshold';
  $('shape').hidden = isTable();
  $('gen-rule').hidden = !p.gen;
  $('cycle-rule').hidden = !p.cycle;
  if (p.gen) { $('birth').value = p.gen.b; $('survive').value = p.gen.s; }
  if (p.cycle) { $('length').value = p.cycle; $('cthr').value = p.threshold[0]; $('cthr').nextElementSibling.textContent = p.threshold[0]; }
  legend();
  $('table-rule').hidden = !isTable();
  if (isTable()) {
    $('tables').value = p.tables ? 'own' : 'shared';
    $('link-mode').value = link();
    $('table-axis').hidden = !p.tables;
    for (const b of $('table-axis').children) b.setAttribute('aria-pressed', +b.dataset.k === editAxis);
    drawTable();
  }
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
const randomTable = () => Array.from({ length: 64 }, () => (Math.random() * 100 < +$('zeros').value ? 0 : Math.random() < 0.5 ? 1 : -1));
// Три таблиці поспіль (192 знаки) і звʼязок осей; одна спільна таблиця є звичайним правилом.
const parseTables = (v) => (typeof v === 'string' && /^[-0+]{192}$/.test(v) ? [0, 1, 2].map((k) => parseTable(v.slice(k * 64, k * 64 + 64))) : null);
const isTable = () => !!(p.table || p.tables);
const current = () => (p.tables ? p.tables[editAxis] : p.table);
const link = () => p.link || 'c';
function ruleFrom(change) {
  if (change.tables) return { ...tableRule(undefined), table: undefined, tables: parseTables(change.tables), link: change.link || 'c' };
  if (change.table) return { ...tableRule(parseTable(change.table)), link: change.link || 'c' };
  return structuredClone({ ...BASE, ...change });
}
function drawTable() {
  const table = current();
  $('table-grid').replaceChildren(...[0, 1, 2, 3].map((d) => {
    const block = document.createElement('div'); block.className = 'tblock';
    const title = document.createElement('p'); title.textContent = `d = ${d}`; block.append(title);
    const unused = d > 0 && (link() === 'i' || (link() === 'h' && !!p.tables && editAxis === 0));
    if (unused) { block.classList.add('off'); title.textContent += ' (не читається)'; }
    for (let k = d * 16; k < d * 16 + 16; k++) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.i = k; b.dataset.v = table[k]; b.textContent = SIGN[table[k]];
      b.setAttribute('aria-label', `d ${d}, попереду група ${(k >> 2) & 3}, позаду група ${k & 3}: ${SIGN[table[k]]}`);
      block.append(b);
    }
    return block;
  }));
  $('table-code').value = tableString(table);
}
function setTable(table, keep = true) {
  if (keep) { undo.push([editAxis, current()]); undo = undo.slice(-50); }
  if (p.tables) p = { ...p, tables: p.tables.map((t, k) => (k === editAxis ? table : t)) };
  else p = { ...p, table };
  sync(); mark('');
}
function mark(id) {
  chosen = id;
  for (const b of $('presets').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.p === id);
  $('current').textContent = id ? PRESETS[id][0] : 'Власні налаштування';
}

// warming: такти, які ще треба прокрутити перед показом; поле тим часом тримає попередню картину.
let warming = null;
const warmUp = (ticks, soft = false) => { warming = { left: ticks, soft }; $('status').textContent = 'Формується…'; };
function warmStep() {
  const start = performance.now();
  do advance(1, false); while (--warming.left > 0 && performance.now() - start < 30);
  if (warming.left > 0) return;
  const { soft } = warming; warming = null; draw(soft);
  if (!$('tab-ornament').hidden) renderTile();
}
function reset(soft = false, hold = false) {
  warming = null;
  unzoom();
  const keep = soft && n === +$('size').value && shown;
  n = +$('size').value;
  if (!keep) { cv.width = cv.height = n; img = cx.createImageData(n, n); target = new Uint8ClampedArray(n * n * 4); shown = new Float32Array(n * n * 4); }
  dissolve = keep ? performance.now() + 2500 : 0;
  const seed = Number($('seed').value) || 99;
  w = p.cycle ? createCycle(n, seed, $('init').value, p.cycle) : createWorld(n, seed, $('init').value);
  sel = -1; history = []; bg = [0, 0, 0]; drift = [0, 0, 0]; age = new Uint8Array(n * n).fill(255); signature = ''; attractor = ''; $('cell').textContent = 'Торкніться клітини на полі.'; if (!hold) draw(!!keep);
}
const setPlay = (v) => { playing = v; $('play').textContent = v ? '❚❚ Пауза' : '▶ Пуск'; };

// Налаштування в адресі: тільки відомі поля в дозволених межах.
const SELECTS = ['size', 'init', 'seed', 'speed', 'palette', 'trail', 'brush', 'fade', 'calm-every', 'calm-set', 'fold'];
const packed = () => (p.tables ? { ...p, table: undefined, tables: p.tables.map(tableString).join('') } : p.table ? { ...p, table: tableString(p.table) } : p);
const MAX_RESTORE = 3000;
let restoreTicks = 0;
function toHash() {
  return '#' + encodeURIComponent(JSON.stringify({ p: packed(), relief: $('relief').checked, lead: $('lead').checked, t: Math.min(w.t, MAX_RESTORE), view, corotate: $('corotate').checked, ui: Object.fromEntries(SELECTS.map((id) => [id, $(id).value])) }));
}
function fromHash(hash = location.hash) {
  if (hash.length < 2) return;
  try {
    const h = JSON.parse(decodeURIComponent(hash.slice(1)));
    const num = (v, lo, hi, def) => (Number.isFinite(v) && v >= lo && v <= hi ? v : def);
    const three = (v, f, def) => (Array.isArray(v) && v.length === 3 ? v.map((x, i) => f(x, def[i])) : def);
    const q = h.p || {};
    restoreTicks = Math.round(num(h.t, 0, MAX_RESTORE, 0));
    $('relief').checked = !!h.relief;
    $('lead').checked = !!h.lead;
    p = {
      r: Math.round(num(q.r, 1, 3, BASE.r)), moore: !!q.moore, wall: !!q.wall,
      threshold: three(q.threshold, (x, d) => Math.round(num(x, 1, 15, d)), BASE.threshold),
      back: three(q.back, (x, d) => Math.round(num(x, 0, 15, d)), BASE.back),
      gate: Math.round(num(q.gate, 0, 6, 0)), noise: num(q.noise, 0, 0.05, 0),
      dir: three(q.dir, (x) => (x < 0 ? -1 : 1), BASE.dir), on: three(q.on, (x) => !!x, BASE.on),
    };
    const digits = (v) => typeof v === 'string' && /^\d{0,9}$/.test(v);
    if (digits(q.gen?.b) && digits(q.gen?.s)) p.gen = { b: q.gen.b, s: q.gen.s };
    else if (q.cycle === 8 || q.cycle === 16) p.cycle = q.cycle;
    const table = parseTable(q.table), tables = parseTables(q.tables), mode = ['h', 'i'].includes(q.link) ? q.link : 'c';
    if (table || tables) p = { ...tableRule(table || undefined), ...(tables ? { table: undefined, tables } : {}), link: mode, noise: p.noise, on: p.on, wall: p.wall };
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
  if (t === 'ornament' && !warming) renderTile();
  stroke = null; place();
  // нижня панель керує головним полем, тому на «Сотах» її сховано
  document.body.classList.toggle('hex', t === 'hex');
  hexShow(t === 'hex');
  illusionShow(t === 'illusion');
};
$('mode').onchange = (e) => {
  if (e.target.value === 'table') p = { ...tableRule(randomTable()), noise: p.noise, on: p.on, wall: p.wall };
  else {
    const mode = e.target.value, keep = { noise: p.noise, on: p.on, wall: p.wall };
    p = mode === 'gen' ? { ...ruleFrom({ r: 1, moore: true, gen: { b: '2', s: '345' } }), ...keep }
      : mode === 'cycle' ? { ...ruleFrom({ cycle: 8, moore: true }), ...keep } : { ...structuredClone(BASE), ...keep };
  }
  undo = []; sync(); reset(); mark('');
};
$('table-grid').onclick = (e) => {
  const i = e.target.dataset.i;
  if (i === undefined) return;
  const table = current().slice(); table[i] = ((table[i] + 2) % 3) - 1; setTable(table);
  $('table-grid').querySelector(`[data-i="${i}"]`).focus();
};
$('mutate').onclick = () => {
  const table = current().slice(), picked = new Set();
  while (picked.size < +$('mutate-k').value) picked.add((Math.random() * 64) | 0);
  for (const i of picked) table[i] = ((table[i] + 1 + 1 + ((Math.random() * 2) | 0)) % 3) - 1;
  setTable(table);
};
$('undo').onclick = () => {
  if (!undo.length) return;
  const [axisWas, table] = undo.pop();
  editAxis = axisWas; setTable(table, false);
};
$('tables').onchange = (e) => {
  if (e.target.value === 'own') p = { ...p, table: undefined, tables: [0, 1, 2].map(() => p.table.slice()) };
  else p = { ...p, table: p.tables[editAxis], tables: undefined };
  undo = []; sync(); mark('');
};
$('link-mode').onchange = (e) => { p.link = e.target.value; sync(); mark(''); };
$('table-axis').onclick = (e) => { if (e.target.dataset.k !== undefined) { editAxis = +e.target.dataset.k; sync(); } };
$('zeros').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; };
$('table-random').onclick = () => { setTable(randomTable()); reset(); };
$('table-code').onchange = (e) => {
  const table = parseTable(e.target.value.trim().replaceAll('−', '-'));
  if (table) setTable(table); else { e.target.value = tableString(current()); }
};
$('corotate').onchange = () => { age.fill(255); draw(); };
$('trail').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; draw(); };
$('brush').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; };
$('reset').onclick = () => reset();
for (const id of ['seed', 'size', 'init']) $(id).onchange = () => reset();
for (const [title, ids] of GROUPS) {
  const h = document.createElement('h2'); h.textContent = title;
  const box = document.createElement('div'); box.className = 'cards';
  for (const id of ids) {
    const [name, note] = PRESETS[id];
    const el = document.createElement('button'); el.type = 'button'; el.dataset.p = id; el.setAttribute('aria-pressed', 'false');
    const head = document.createElement('b'), text = document.createElement('span'); head.textContent = name; text.textContent = note;
    const src = THUMBS[`./thumbs/${id}.png`];
    if (src && (ids === BEAUTY || ids === KALEIDO)) {
      const pic = new Image(96, 96); pic.src = src; pic.alt = ''; pic.loading = 'lazy'; el.append(pic); box.classList.add('gallery');
    }
    el.append(head, text); box.append(el);
  }
  $('presets').append(h, box);
}
// Пресет «Краси» задає вигляд; інші повертають те, що вибрав користувач.
const LOOK = ['palette', 'speed', 'size', 'fold', 'relief', 'lead'];
let own = {};
const read = (id) => ($(id).type === 'checkbox' ? ($(id).checked ? '1' : '') : $(id).value);
const write = (id, v) => { if ($(id).type === 'checkbox') $(id).checked = !!v; else $(id).value = v; };
const remember = () => { own = Object.fromEntries(LOOK.map((id) => [id, read(id)])); };
function apply(id, soft = false) {
  const [, note, change, init = 'random', corotate = false, style = {}] = PRESETS[id];
  for (const key of LOOK) write(key, style[key] ?? own[key]);
  legend();
  $('corotate').checked = corotate;
  p = ruleFrom(change);
  undo = []; editAxis = 0; $('init').value = init; $('seed').value = style.seed ?? 99; $('preset-note').textContent = note; sync(); reset(soft, !!style.warm); mark(id); setPlay(playing);
  if (style.warm) warmUp(style.warm, soft);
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
// Збережені налаштування: список { name, hash }. Старе одиночне збереження переноситься в список.
function saved() {
  try {
    const list = JSON.parse(localStorage.getItem(LIST) || '[]'), old = localStorage.getItem(OWN);
    if (old && !localStorage.getItem(LIST)) return [{ name: 'Моє', hash: old }];
    return Array.isArray(list) ? list.filter((x) => typeof x?.name === 'string' && typeof x?.hash === 'string') : [];
  } catch { return []; }
}
function store(list) {
  try { localStorage.setItem(LIST, JSON.stringify(list)); return true; } catch { return false; }
}
// маленька картинка поточного поля для списку збережених
function snapshot() {
  snap();
  const c = document.createElement('canvas'); c.width = c.height = 64;
  c.getContext('2d').drawImage(cv, 0, 0, 64, 64);
  return c.toDataURL('image/png');
}
function restore() {
  reset(false, !!restoreTicks);
  if (restoreTicks) warmUp(restoreTicks);
  restoreTicks = 0;
}
function drawSaved() {
  $('saved').replaceChildren(...saved().map((x, i) => {
    const li = document.createElement('li'), open = document.createElement('button'), del = document.createElement('button');
    open.type = del.type = 'button'; open.textContent = x.name; open.dataset.open = i;
    if (/^data:image\/png;base64,[\w+/=]+$/.test(x.pic)) { const img = new Image(); img.src = x.pic; img.alt = ''; open.prepend(img); } del.textContent = '✕'; del.dataset.del = i;
    del.setAttribute('aria-label', `Видалити «${x.name}»`);
    li.append(open, del); return li;
  }));
}
$('save').onclick = () => {
  const list = saved(), name = $('save-name').value.trim() || `Моє ${list.length + 1}`;
  const ok = store([...list.filter((x) => x.name !== name), { name, hash: toHash(), pic: snapshot() }].slice(-30));
  $('preset-note').textContent = ok ? `Збережено: ${name}.` : 'Браузер не дозволяє зберегти.';
  $('save-name').value = ''; drawSaved();
};
$('saved').onclick = (e) => {
  const list = saved(), { open, del } = e.target.closest('button')?.dataset ?? {};
  if (del !== undefined) { store(list.filter((_, i) => i !== +del)); drawSaved(); return; }
  if (open === undefined || !list[+open]) return;
  fromHash(list[+open].hash); remember(); setView(view); sync(); restore(); mark(''); $('current').textContent = list[+open].name;
};

// Перемикання пресетів стрілками й само.
function shift(step) {
  const i = ORDER.indexOf(chosen);
  apply(ORDER[(i < 0 ? 0 : i + step + ORDER.length) % ORDER.length], true);
}
$('prev').onclick = () => shift(-1);
$('next').onclick = () => shift(1);
let show = 0;
$('slideshow').onchange = (e) => {
  clearInterval(show);
  if (+e.target.value) { setPlay(true); show = setInterval(() => { if (playing && !document.hidden) shift(1); }, +e.target.value * 1000); }
};

let captionTimer = 0;
function caption(text) {
  clearTimeout(captionTimer);
  const on = !!text && $('captions').checked;
  $('caption').textContent = on ? text : $('caption').textContent; $('caption').classList.toggle('on', on);
  if (on) captionTimer = setTimeout(() => $('caption').classList.remove('on'), 6000);
}
// Споглядання: лише поле, картини «Краси» змінюють одна одну через розчинення.
let calm = 0, wasPlaying = true;
const inCalm = () => document.body.classList.contains('calm');
function setCalm(on) {
  if (on === inCalm()) return;
  clearInterval(calm);
  if (on) {
    wasPlaying = playing; clearInterval(show); $('slideshow').value = '0';
    document.body.classList.add('calm'); setFull(true); setView('0');
    const set = { beauty: BEAUTY, kaleido: KALEIDO, all: [...KALEIDO, ...BEAUTY] }[$('calm-set').value];
    // палітра за часом доби не змінює вибір користувача: вона лише накладається на картину
    const hang = (id) => {
      apply(id, true);
      if ($('daytime').checked) { $('palette').value = hourPalette(new Date().getHours()); legend(); draw(true); }
      caption(PRESETS[id][0]);
    };
    if (!set.includes(chosen) || $('daytime').checked) hang(set.includes(chosen) ? chosen : set[0]); else caption(PRESETS[chosen][0]);
    setPlay(true);
    const every = +$('calm-every').value;
    if (every) calm = setInterval(() => { if (!document.hidden) hang(set[(set.indexOf(chosen) + 1) % set.length]); }, every * 1000);
  } else { document.body.classList.remove('calm'); setFull(false); setPlay(wasPlaying); caption(''); }
  keepAwake();
}
$('contemplate').onclick = () => setCalm(true);

// Не гасити екран, поки модуль відкритий (де браузер це вміє).
let lock = null;
async function keepAwake() {
  try {
    if (($('wake').checked || inCalm()) && !document.hidden) lock = await navigator.wakeLock.request('screen');
    else { await lock?.release(); lock = null; }
  } catch { $('wake').checked = false; }
}
$('wake-row').hidden = !navigator.wakeLock;
$('wake').onchange = keepAwake;
document.addEventListener('visibilitychange', () => { if ($('wake').checked || inCalm()) keepAwake(); });
const soften = () => { cv.style.imageRendering = $('smooth').checked ? 'auto' : 'pixelated'; };
$('smooth').onchange = soften;

// Весь екран: власний режим, бо Safari на iPhone не дає Fullscreen API.
function setFull(on) {
  document.body.classList.toggle('full', on); $('full').setAttribute('aria-pressed', on);
  $('full').textContent = on ? '✕' : '⛶'; $('full').setAttribute('aria-label', on ? 'Вийти з повного екрана' : 'На весь екран'); unzoom();
}
$('full').onclick = () => setFull(!document.body.classList.contains('full'));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (inCalm()) setCalm(false); else setFull(false); } });
$('view').onclick = (e) => { if (e.target.dataset.v) { setView(e.target.dataset.v); draw(); } };
for (const [id, key] of [['birth', 'b'], ['survive', 's']]) $(id).onchange = (e) => {
  p.gen = { ...p.gen, [key]: [...new Set(e.target.value.replace(/\D/g, ''))].sort().join('') }; sync(); mark('');
};
$('length').onchange = (e) => { p.cycle = +e.target.value; sync(); reset(); mark(''); };
$('cthr').oninput = (e) => { p.threshold = [0, 1, 2].map(() => +e.target.value); e.target.nextElementSibling.textContent = e.target.value; };
$('moore').onchange = (e) => { p.moore = e.target.value === '1'; };
$('wall').onchange = (e) => { p.wall = e.target.value === '1'; };
$('axis').onchange = (e) => { axis = e.target.value; sync(); };
$('palette').onchange = () => { remember(); legend(); draw(); };
for (const id of ['speed', 'size']) $(id).addEventListener('change', remember);
$('limit').onchange = () => draw();
for (const id of ['fold', 'relief', 'lead']) $(id).onchange = () => { remember(); draw(); };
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
// Жести на полі: дотик, малювання, два пальці (масштаб і зсув), подвійний дотик.
const port = $('viewport'), fingers = new Map();
let zoom = 1, tx = 0, ty = 0, pinch = null, moved = 0, lastTap = 0;
// Мандала: поки відкрита її вкладка, палець малює симетричний мазок.
const drawing = () => !$('tab-mandala').hidden && !inCalm();
let stroke = null;
function dab(x, y) {
  const R = +$('mandala-brush').value, sym = +$('mandala-sym').value, shiftOf = $('corotate').checked ? drift : [0, 0, 0];
  stroke.length++;
  // значення міняється вздовж мазка: саме перепади й породжують хвилі
  const value = p.gen ? (stroke.length % 9 < 6 ? 1 : 2) : ((stroke.length >> 2) % 3) + 1;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) for (const [u, v] of mirrored((x + dx + n) % n, (y + dy + n) % n, n, sym)) {
    const i = v * n + u;
    for (let a = 0; a < 3; a++) w.s[a][i] = (value + shiftOf[a]) & 3;
    // у довгому циклі фазу задає пара WHO, WHERE
    if (p.cycle) { w.s[0][i] = value; w.s[1][i] = 0; }
  }
}
function strokeTo(e) {
  const [x, y] = cellAt(e), [fx, fy] = stroke.last ?? [x, y], steps = Math.max(1, Math.abs(x - fx), Math.abs(y - fy));
  for (let s = stroke.last ? 1 : 0; s <= steps; s++) dab(Math.round(fx + ((x - fx) * s) / steps), Math.round(fy + ((y - fy) * s) / steps));
  stroke.last = [x, y]; signature = ''; sel = -1; draw();
}
$('mandala-new').onclick = () => {
  const { name, rule } = MANDALA[$('mandala-kind').value];
  p = ruleFrom(rule); undo = []; editAxis = 0;
  $('size').value = '128'; $('fold').value = '1'; $('corotate').checked = false; $('lead').checked = false; $('relief').checked = true; $('speed').value = '12';
  if (!['jewel', 'frost', 'autumn', 'twilight', 'night'].includes($('palette').value)) $('palette').value = 'jewel';
  setView('0'); sync(); reset();
  for (const s of w.s) s.fill(0);
  for (const d of w.d2) d.fill(0);
  draw(); mark(''); $('current').textContent = `Мандала: ${name.toLowerCase()}`; setPlay(true);
  $('viewport').scrollIntoView({ block: 'start', behavior: 'smooth' });
};
$('mandala-kind').onchange = () => $('mandala-new').click();
function place() {
  const size = cv.offsetWidth;
  zoom = Math.min(8, Math.max(1, zoom));
  tx = Math.min(0, Math.max(size * (1 - zoom), tx)); ty = Math.min(0, Math.max(size * (1 - zoom), ty));
  cv.style.transform = zoom === 1 ? '' : `translate(${tx}px,${ty}px) scale(${zoom})`;
  $('unzoom').hidden = zoom === 1; $('unzoom').textContent = `${zoom.toFixed(1)}× ✕`;
  port.classList.toggle('grab', zoom > 1 || $('tool').value !== 'inspect' || drawing());
}
function unzoom() { zoom = 1; tx = ty = 0; place(); }
function zoomAt(next, x, y) { const k = Math.min(8, Math.max(1, next)) / zoom; tx = x - (x - tx) * k; ty = y - (y - ty) * k; zoom *= k; place(); }
const local = (e) => { const r = cv.parentElement.getBoundingClientRect(); return [e.clientX - r.left - cv.offsetLeft, e.clientY - r.top - cv.offsetTop]; };
function cellAt(e) {
  const r = cv.getBoundingClientRect(), pos = (v, len) => Math.max(0, Math.min(n - 1, Math.floor((v / len) * n)));
  const x = pos(e.clientX - r.left, r.width), y = pos(e.clientY - r.top, r.height), map = mirrorMap();
  return map ? [map[y * n + x] % n, (map[y * n + x] / n) | 0] : [x, y];
}
function paintAt(e) {
  const [x, y] = cellAt(e), tool = $('tool').value;
  const k = view === 'all' || view === 'move' || view === 'trail' ? [0, 1, 2] : [+view];
  const R = +$('brush').value, shiftOf = $('corotate').checked ? drift : [0, 0, 0];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const i = ((y + dy + n) % n) * n + ((x + dx + n) % n);
    for (const a of k) w.s[a][i] = tool === 'noise' ? (Math.random() * 4) | 0 : (+tool + shiftOf[a]) & 3;
  }
  signature = '';
  // після ручної зміни історія переходів цих клітин уже не відповідає стану
  sel = -1; $('cell').textContent = 'Торкніться клітини на полі.'; draw();
}
port.addEventListener('pointerdown', (e) => {
  if (e.target !== cv) return;
  if (inCalm()) { fingers.set(e.pointerId, local(e)); moved = 0; return; }
  fingers.set(e.pointerId, local(e)); cv.setPointerCapture(e.pointerId);
  if (fingers.size === 1 && drawing()) { moved = 0; stroke = { length: stroke?.length ?? 0, last: null }; strokeTo(e); return; }
  if (fingers.size === 1) { moved = 0; if ($('tool').value !== 'inspect') paintAt(e); }
  else { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; moved = 99; }
});
port.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const now = local(e); fingers.set(e.pointerId, now);
  moved += Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1]);
  if (fingers.size > 1 && pinch) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    tx += mid[0] - pinch.mid[0]; ty += mid[1] - pinch.mid[1]; zoomAt(zoom * (d / pinch.d), ...mid); pinch = { d, mid };
  } else if (drawing()) { if (stroke) strokeTo(e); }
  else if ($('tool').value !== 'inspect') paintAt(e);
  else if (zoom > 1) { tx += now[0] - was[0]; ty += now[1] - was[1]; place(); }
});
function lift(e, cancelled) {
  if (!fingers.delete(e.pointerId)) return;
  if (fingers.size < 2) pinch = null;
  if (inCalm()) { if (!cancelled && !fingers.size && moved <= 8) setCalm(false); return; }
  if (cancelled || fingers.size || moved > 8 || $('tool').value !== 'inspect' || drawing()) return;
  if (e.timeStamp - lastTap < 300) { zoomAt(zoom > 1 ? 1 : 3, ...local(e)); lastTap = 0; return; }
  lastTap = e.timeStamp;
  const [x, y] = cellAt(e); sel = y * n + x; draw();
}
port.addEventListener('pointerup', (e) => lift(e, false));
port.addEventListener('pointercancel', (e) => lift(e, true));
cv.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); zoomAt(zoom * Math.exp(-e.deltaY / 200), ...local(e)); }, { passive: false });
for (const type of ['gesturestart', 'gesturechange', 'dblclick']) port.addEventListener(type, (e) => e.preventDefault());
$('unzoom').onclick = unzoom;
$('tool').onchange = place;
addEventListener('resize', place);
for (const input of document.querySelectorAll('.row input[type=range]')) {
  const make = (dir, label) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'nudge'; b.textContent = label;
    b.setAttribute('aria-label', dir > 0 ? 'Більше' : 'Менше');
    b.onclick = (e) => { e.preventDefault(); dir > 0 ? input.stepUp() : input.stepDown(); input.dispatchEvent(new Event('input')); };
    return b;
  };
  input.before(make(-1, '−')); input.nextElementSibling.after(make(1, '+'));
}
const flash = (id, text) => { const el = $(id), was = el.dataset.label || (el.dataset.label = el.textContent); el.textContent = text; setTimeout(() => { el.textContent = was; }, 2000); };
$('link').onclick = async () => {
  window.history.replaceState(null, '', toHash());
  const url = new URL('trit.html' + toHash(), location.href).href;
  try {
    if (navigator.share) await navigator.share({ title: 'SUBIT-TRIT', url });
    else { await navigator.clipboard.writeText(url); flash('link', 'Скопійовано'); }
  } catch (e) { if (e.name !== 'AbortError') flash('link', 'Посилання в адресному рядку'); }
};
async function saveFile(file) {
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// на iPhone та iPad меню «Поділитися» дає зберегти у Фото
async function savePicture(canvas, name) {
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  await saveFile(new File([blob], name, { type: 'image/png' }));
}
$('png').onclick = () => {
  snap();
  const big = document.createElement('canvas'); big.width = big.height = n * Math.max(6, Math.ceil(1024 / n));
  const b = big.getContext('2d'); b.imageSmoothingEnabled = false; b.drawImage(cv, 0, 0, big.width, big.height);
  return savePicture(big, `subit-trit-${w.t}.png`);
};
const phasesFor = (axis) => Uint8Array.from({ length: n * n }, (_, i) => (p.cycle ? cycleIndex(w.s[0][i], w.s[1][i]) % p.cycle : w.s[axis][i]));
function picture(size, folds, wall) {
  const axis = ['0', '1', '2'].includes(view) ? +view : 0, pal = PALETTES[$('palette').value];
  const data = poster(phasesFor(axis), n, p.cycle ? wheel(pal, p.cycle) : pal, { size, gradient: $('poster-style').value === 'gradient', style: $('poster-style').value, folds, shaded: $('relief').checked, lead: $('lead').checked, wall });
  const c = document.createElement('canvas'); c.width = c.height = size;
  c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
  return c;
}
// Орнамент: одна плитка, з якої складається і зразок, і файл. Стіни поля тут не враховуються, щоб плитка стикувалась.
let tile = null;
function renderTile() {
  tile = { c: picture(1024, +$('tile-sym').value, false), name: `subit-trit-tile-${$('seed').value}-${w.t}.png` };
  showTile();
}
function showTile() {
  if (!tile) return;
  const c = $('tile-preview'), x = c.getContext('2d'), size = c.width, kind = $('tile-view').value;
  const repeat = kind === 'pillow' ? 3 : +kind, step = size / repeat;
  x.clearRect(0, 0, size, size);
  x.save();
  if (kind === 'pillow') {
    // подушка: опуклий квадрат із тінню
    const a = size * 0.12, b = size - a, k = size * 0.06;
    x.beginPath(); x.moveTo(a, a); x.quadraticCurveTo(size / 2, a + k, b, a); x.quadraticCurveTo(b - k, size / 2, b, b);
    x.quadraticCurveTo(size / 2, b - k, a, b); x.quadraticCurveTo(a + k, size / 2, a, a); x.closePath();
    x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = size * 0.07; x.shadowOffsetY = size * 0.04; x.fillStyle = '#222'; x.fill();
    x.shadowColor = 'transparent'; x.clip();
  }
  for (let j = 0; j < repeat; j++) for (let i = 0; i < repeat; i++) x.drawImage(tile.c, i * step, j * step, step, step);
  if (kind === 'pillow') {
    const light = x.createRadialGradient(size * 0.4, size * 0.38, size * 0.05, size / 2, size / 2, size * 0.55);
    light.addColorStop(0, 'rgba(255,255,255,.16)'); light.addColorStop(0.5, 'rgba(0,0,0,0)'); light.addColorStop(1, 'rgba(0,0,0,.6)');
    x.fillStyle = light; x.fillRect(0, 0, size, size);
  }
  x.restore();
}
$('tile-sym').onchange = renderTile;
$('tile-view').onchange = showTile;
$('tile-update').onclick = renderTile;
$('tile-save').onclick = () => { if (tile) savePicture(tile.c, tile.name); };
function makeWord() {
  const text = $('word').value;
  if (!normalWord(text)) { $('word-note').textContent = 'Введіть слово чи дату.'; return; }
  const { preset, seed, palette } = fromWord(text);
  apply(preset);
  const look = WORD_LOOK[preset];
  $('seed').value = seed; $('palette').value = palette; $('relief').checked = look.relief; $('lead').checked = look.lead; legend();
  reset(false, true); warmUp(look.warm);
  setPlay(false);
  $('current').textContent = text.trim();
  $('word-note').textContent = `«${text.trim()}»: ${PRESETS[preset][0]}, насіння ${seed}. Пуск покаже, як візерунок живе далі.`;
}
$('word-make').onclick = makeWord;
$('word').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('word').blur(); makeWord(); } };
// Друк рахується у фоновому потоці; окрема кнопка збереження потрібна, бо «Поділитися» приймає лише свіжий дотик.
let press = null;
const ready = {};
const printButtons = ['poster', 'series', 'svg'];
function runPress(job, status, onmessage) {
  press?.terminate();
  for (const id of printButtons) $(id).disabled = true;
  $('print-status').textContent = status;
  const done = (text) => { press.terminate(); press = null; for (const id of printButtons) $(id).disabled = false; $('print-status').textContent = text; };
  try { press = new Worker(new URL('./print.worker.mjs', import.meta.url), { type: 'module' }); }
  catch { for (const id of printButtons) $(id).disabled = false; $('print-status').textContent = 'Браузер не дозволяє фонову роботу.'; return; }
  press.onmessage = ({ data }) => onmessage(data, done);
  press.onerror = () => done('Не вдалося. Спробуйте менший розмір.');
  press.postMessage(job);
}
const printJob = () => {
  const axis = ['0', '1', '2'].includes(view) ? +view : 0, pal = PALETTES[$('palette').value];
  return { n, axis, phases: phasesFor(axis), colors: p.cycle ? wheel(pal, p.cycle) : pal };
};
const printOpts = (size) => ({ size, gradient: $('poster-style').value === 'gradient', style: $('poster-style').value, folds: +$('fold').value, shaded: $('relief').checked, lead: $('lead').checked, wall: p.wall });
function preview(canvas) {
  const c = $('print-preview');
  c.getContext('2d').clearRect(0, 0, c.width, c.height); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); c.hidden = false;
}
$('poster').onclick = () => {
  const size = +$('poster-size').value, name = `subit-trit-poster-${$('seed').value}-${w.t}.png`;
  $('poster-save').hidden = true;
  runPress({ kind: 'poster', ...printJob(), opts: printOpts(size) }, size > 2048 ? 'Малюється… великий постер може тривати хвилину.' : 'Малюється…', ({ data }, done) => {
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').putImageData(new ImageData(data, size, size), 0, 0);
    ready.poster = { c, name }; preview(c); $('poster-save').hidden = false; done('Постер готовий.');
  });
};
$('poster-save').onclick = () => savePicture(ready.poster.c, ready.poster.name);
// Серія: той самий пресет і правило, різні насіння; перше — поточне.
$('series').onclick = () => {
  const k = +$('series-k').value, side = 4096, gap = 96, label = 64, cell = Math.floor((side - gap * (k + 1) - label * k) / k);
  const first = +$('seed').value || 99, seeds = Array.from({ length: k * k }, (_, i) => ((first - 1 + i * 7919) % 99999) + 1);
  const sheet = document.createElement('canvas'), x = sheet.getContext('2d'), tmp = document.createElement('canvas');
  sheet.width = sheet.height = side; tmp.width = tmp.height = cell;
  x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, side, side); x.fillStyle = '#333'; x.font = '36px system-ui, sans-serif'; x.textAlign = 'center';
  const left = (side - k * cell - (k - 1) * gap) / 2, name = `subit-trit-series-${first}.png`;
  $('series-save').hidden = true;
  const job = { kind: 'series', ...printJob(), phases: null, p: structuredClone(p), init: $('init').value, ticks: Math.min(1000, w.t), seeds, opts: printOpts(cell) };
  runPress(job, `Малюється 1 з ${k * k}…`, (m, done) => {
    if (m.done) { ready.series = { c: sheet, name }; preview(sheet); $('series-save').hidden = false; return done('Серія готова.'); }
    const px = left + (m.i % k) * (cell + gap), py = gap + ((m.i / k) | 0) * (cell + label + gap);
    tmp.getContext('2d').putImageData(new ImageData(m.data, cell, cell), 0, 0);
    x.drawImage(tmp, px, py); x.fillText(`№ ${m.seed}`, px + cell / 2, py + cell + 46);
    preview(sheet); $('print-status').textContent = `Малюється ${Math.min(k * k, m.i + 2)} з ${k * k}…`;
  });
};
$('series-save').onclick = () => savePicture(ready.series.c, ready.series.name);
$('svg').onclick = () => {
  const name = `subit-trit-${$('seed').value}-${w.t}.svg`;
  $('svg-save').hidden = true;
  runPress({ kind: 'svg', ...printJob(), fill: $('svg-kind').value === 'fill', opts: { ...printOpts(0), S: 4 * Math.min(n, 192) } }, 'Обводяться контури…', (m, done) => {
    ready.svg = new File([m.svg], name, { type: 'image/svg+xml' });
    const img = new Image(); img.onload = () => { preview(img); URL.revokeObjectURL(img.src); }; img.src = URL.createObjectURL(ready.svg);
    $('svg-save').hidden = false; done(`SVG готовий, ${Math.round(ready.svg.size / 1024)} КБ.`);
  });
};
$('svg-save').onclick = () => saveFile(ready.svg);

const MIME = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream
  ? ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) : null;
let film = null, clip = null;
// Петля: спершу поле проживає потрібні такти (кадри запамʼятовуються), тоді вони програються в реальному часі на окреме полотно.
let looping = false, loopFile = null;
const hash = (bytes, h = 0x811c9dc5) => { for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619); return h >>> 0; };
const nextFrame = () => new Promise(requestAnimationFrame);
async function makeLoop() {
  if (looping) return;
  if (film) film.recorder.stop();
  const speed = rate(), seconds = +$('loop-length').value, want = Math.round(speed * seconds), fade = Math.round(want / 4), longest = Math.round(speed * 30);
  const [W, H] = $('loop-format').value.split('x').map(Number), size = n;
  looping = true; setPlay(false); sel = -1; warming = null;
  $('loop').disabled = true; $('loop-save').hidden = true; $('loop-preview').hidden = true;
  try {
    const frames = [], keys = [], total = Math.max(want + fade, longest + 1);
    let plan = null;
    while (frames.length < total && !plan) {
      draw();
      if (n !== size) throw new Error('поле змінилося');
      frames.push(target.slice());
      keys.push(`${w.s.reduce((h, s) => hash(s, h), 0x811c9dc5)}.${hash(target)}`);
      advance(1, false);
      if (frames.length % 8 === 0) {
        $('loop-status').textContent = `Поле живе: ${Math.round((100 * frames.length) / total)}%…`;
        if (p.noise === 0) { const found = loopPlan(keys, { want, fade, longest }); if (found.period) plan = found; }
        await nextFrame();
      }
    }
    plan ??= loopPlan(p.noise === 0 ? keys : keys.map((_, i) => i), { want, fade, longest });
    if (plan.period === 1) throw new Error('поле нерухоме, петля вийшла б однією картинкою');
    const entry = ({ a, b, mix }) => (b === undefined ? frames[a] : frames[a].map((v, i) => v + (frames[b][i] - v) * mix));
    const cycle = plan.frames.map(entry), length = cycle.length / speed;
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H;
    const small = document.createElement('canvas'), sx = small.getContext('2d'); small.width = small.height = n;
    const pixels = sx.createImageData(n, n), side = Math.min(W, H);
    const paint = (time) => {
      const pos = (time * speed) % cycle.length, i = Math.floor(pos), t = $('fade').value === 'sharp' ? 0 : pos - i, a = cycle[i], b = cycle[(i + 1) % cycle.length];
      for (let k = 0; k < a.length; k++) pixels.data[k] = a[k] + (b[k] - a[k]) * t;
      sx.putImageData(pixels, 0, 0);
      x.imageSmoothingEnabled = $('smooth').checked;
      // поле замкнене в тор, тож повтор по довгій стороні не дає швів
      for (let dy = ((H - side) / 2) % side - side; dy < H; dy += side) for (let dx = ((W - side) / 2) % side - side; dx < W; dx += side) x.drawImage(small, dx, dy, side, side);
    };
    paint(0);
    const chunks = [], recorder = new MediaRecorder(c.captureStream(30), { mimeType: MIME, videoBitsPerSecond: 12e6 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((ok) => { recorder.onstop = ok; });
    recorder.start();
    const start = performance.now();
    for (let time = 0; time < length; time = (await nextFrame() - start) / 1000) {
      paint(Math.max(0, time));
      $('loop-status').textContent = `Записується: ${Math.max(0, Math.floor(time))} з ${Math.round(length)} с…`;
    }
    // останній кадр перед стиком: інакше запис обривається трохи раніше за кінець петлі
    paint(length - 1 / 60); await nextFrame(); await nextFrame();
    recorder.stop(); await stopped;
    const type = MIME.split(';')[0];
    loopFile = new File(chunks, `subit-trit-loop-${$('seed').value}.${type.split('/')[1]}`, { type });
    if ($('loop-preview').src) URL.revokeObjectURL($('loop-preview').src);
    $('loop-preview').src = URL.createObjectURL(loopFile); $('loop-preview').hidden = false; $('loop-preview').play().catch(() => {});
    $('loop-save').hidden = false;
    $('loop-status').textContent = `Готово: ${Math.round(length)} с, ${plan.period ? `точний період ${plan.period} тактів` : 'кінець плавно перетікає в початок'}.`;
  } catch (e) { $('loop-status').textContent = `Петля не вийшла: ${e.message}.`; }
  looping = false; $('loop').disabled = false; draw();
}
$('loop').onclick = makeLoop;
$('loop-save').onclick = () => saveFile(loopFile);
if (!MIME) { $('loop').disabled = true; $('loop-status').textContent = 'Цей браузер не вміє записувати відео.'; }

// Ембієнт: вимкнений, доки його не ввімкнули; мовчить на паузі та у схованій вкладці.
let audio = null, player = null, soundTimer = 0, heard = null;
const loudness = () => (playing && !document.hidden ? +$('volume').value / 100 : 0);
function listen() {
  player.volume(loudness());
  const now = Uint8Array.from({ length: n * n }, (_, i) => phaseOf(i));
  if (loudness() && heard?.length === now.length) player.play(notes(heard, now, n));
  heard = now;
}
const phaseOf = (i) => (p.cycle ? cycleIndex(w.s[0][i], w.s[1][i]) % p.cycle : w.s[['0', '1', '2'].includes(view) ? +view : 0][i]);
function setSound(on) {
  clearInterval(soundTimer); player?.stop(); audio?.close(); audio = player = heard = null;
  $('sound').checked = on; $('volume-row').hidden = !on;
  $('sound-btn').textContent = on ? '🔊' : '🔇'; $('sound-btn').setAttribute('aria-pressed', on);
  if (!on) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  try { audio = new Context(); audio.resume(); player = ambient(audio); player.volume(loudness()); soundTimer = setInterval(listen, 1100); }
  catch { setSound(false); $('preset-note').textContent = 'Цей браузер не відтворює звук.'; }
}
$('sound').onchange = (e) => setSound(e.target.checked);
$('sound-btn').onclick = () => setSound(!$('sound').checked);
$('volume').oninput = (e) => { e.target.nextElementSibling.textContent = e.target.value; player?.volume(loudness()); };
document.addEventListener('visibilitychange', () => player?.volume(loudness()));

// Схема: те, що видно на екрані (з калейдоскопом), у чотирьох кольорах, із символами, сіткою по 10 і лічбою.
$('chart').onclick = () => {
  const S = +$('chart-size').value, map = mirrorMap(), L = p.cycle || 4, pal = PALETTES[$('palette').value], colors = p.cycle ? wheel(pal, L) : pal;
  const pieces = Uint8Array.from({ length: n * n }, (_, i) => piece(phaseOf(map ? map[i] : i), L));
  const { cells, counts } = chart(pieces, n, S), four = [0, 1, 2, 3].map((q) => colors[(q * L) / 4]);
  const cell = Math.floor(3072 / S), side = cell * S, edge = 96, c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = side + 2 * edge; c.height = side + edge + 520;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.textAlign = 'center'; x.textBaseline = 'middle';
  const ink = (rgb) => (0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2] > 130 ? '#000' : '#fff');
  x.font = `${Math.round(cell * 0.7)}px system-ui, sans-serif`;
  for (let i = 0; i < S * S; i++) {
    const q = cells[i], px = edge + (i % S) * cell, py = edge + ((i / S) | 0) * cell;
    x.fillStyle = `rgb(${four[q]})`; x.fillRect(px, py, cell, cell);
    x.fillStyle = ink(four[q]); x.fillText(SYMBOLS[q], px + cell / 2, py + cell / 2);
  }
  for (let i = 0; i <= S; i++) {
    const bold = i % 10 === 0 || i === S, at = edge + i * cell;
    x.fillStyle = bold ? '#000' : 'rgba(0,0,0,.35)';
    const w1 = bold ? 4 : 1;
    x.fillRect(at - w1 / 2, edge, w1, side); x.fillRect(edge, at - w1 / 2, side, w1);
    if (i && i % 10 === 0) { x.fillStyle = '#000'; x.font = '30px system-ui, sans-serif'; x.fillText(i, at, edge - 30); x.fillText(i, edge - 40, at); }
  }
  x.textAlign = 'left'; x.font = '52px system-ui, sans-serif';
  counts.forEach((count, q) => {
    const py = side + edge + 60 + q * 80;
    x.fillStyle = `rgb(${four[q]})`; x.fillRect(edge, py, 60, 60);
    x.strokeStyle = '#000'; x.strokeRect(edge, py, 60, 60);
    x.fillStyle = ink(four[q]); x.fillText(SYMBOLS[q], edge + 14, py + 32);
    x.fillStyle = '#000'; x.fillText(`#${four[q].map((v) => v.toString(16).padStart(2, '0')).join('')} — ${count} хрестиків`, edge + 90, py + 32);
  });
  const cm = (count) => ((S / count) * 2.54).toFixed(0);
  x.fillText(`${S} × ${S}; на канві 14 ct близько ${cm(14)} × ${cm(14)} см`, edge, side + edge + 420);
  ready.chart = { c, name: `subit-trit-chart-${S}-${$('seed').value}.png` };
  const shown_ = $('chart-preview'); shown_.width = c.width; shown_.height = c.height; shown_.getContext('2d').drawImage(c, 0, 0); shown_.hidden = false;
  $('chart-save').hidden = false; $('craft-status').textContent = 'Схема готова. Кольори ниток доберіть за зразками: коди тут екранні.';
};
$('chart-save').onclick = () => savePicture(ready.chart.c, ready.chart.name);
$('stl').onclick = () => {
  const map = mirrorMap(), phases = Uint8Array.from({ length: n * n }, (_, i) => phaseOf(map ? map[i] : i));
  const bytes = stl(phases, n, p.cycle || 4);
  ready.stl = new File([bytes], `subit-trit-relief-${$('seed').value}.stl`, { type: 'model/stl' });
  $('stl-save').hidden = false; $('craft-status').textContent = `Модель готова: 100 × 100 мм, ${(bytes.length / 1048576).toFixed(1)} МБ.`;
};
$('stl-save').onclick = () => saveFile(ready.stl);

// Соти: власне поле й полотно; живуть, лише поки відкрита вкладка. Темп сталий, 6 тактів за секунду.
const HEX_RADIUS = 60;
let hex = null, hexPixels = null, hexTimer = 0, hexSeed = 1, hexRunning = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const hexRule = () => HEX_RULES[$('hex-kind').value];
function hexDraw() {
  const cv_ = $('hex-view'), x = cv_.getContext('2d'), rule = hexRule(), pal = PALETTES[$('palette').value];
  hexPixels ??= pixelMap(hex, cv_.width);
  // колір клітини: фаза циклу або час замерзання, плавно по колу палітри
  const ring = wheel(pal, 16);
  const color = (i) => (rule.kind === 'snow' ? (hex.s[i] ? ring[(hex.age[i] >> 0) % 16] : [16, 18, 36]) : ring[(hex.s[i] * 16) / rule.L | 0]);
  const colors = hex.cells.map((_, i) => color(i)), img = x.createImageData(cv_.width, cv_.height);
  for (let k = 0; k < hexPixels.length; k++) {
    const i = hexPixels[k], c = i < 0 ? [6, 8, 12] : colors[i];
    img.data[k * 4] = c[0]; img.data[k * 4 + 1] = c[1]; img.data[k * 4 + 2] = c[2]; img.data[k * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
function hexStop() { clearInterval(hexTimer); hexTimer = 0; }
function hexRun() {
  hexStop();
  $('hex-play').textContent = hexRunning ? '❚❚ Пауза' : '▶ Пуск';
  if (!hexRunning) return;
  hexTimer = setInterval(() => {
    if (document.hidden) return;
    const changed = tickHex(hex, hexRule());
    hexDraw();
    $('hex-status').textContent = `Такт ${hex.t}`;
    if (!changed) { hexRunning = false; hexRun(); $('hex-status').textContent = `Готово на такті ${hex.t - 1}. «Новий» почне інший.`; }
  }, 1000 / 6);
}
function hexNew(seed) {
  // деякі насіння циклу завмирають у кілька плям: тоді береться наступне
  for (let tries = 0; tries < 30; tries++) {
    hexSeed = seed + tries;
    hex = createHex(HEX_RADIUS, hexRule(), hexSeed, +$('hex-sym').value);
    if (hexRule().kind !== 'cycle') break;
    // на старті лише плями: прокручуємо, доки не зʼявиться візерунок
    let changed = 0;
    for (let t = 0; t < 60; t++) changed = tickHex(hex, hexRule());
    if (changed > hex.cells.length / 20) break;
  }
  $('hex-status').textContent = `Такт ${hex.t}`;
  hexDraw(); hexRun();
}
function hexShow(on) {
  if (!on) return hexStop();
  if (!hex) return hexNew(1);
  hexDraw(); hexRun();
}
$('hex-kind').replaceChildren(...Object.entries(HEX_RULES).map(([id, r]) => new Option(r.name, id)));
const randomSeed = () => 2 + Math.floor(Math.random() * 99998);
$('hex-kind').onchange = () => { hexRunning = true; hexNew(hexRule().kind === 'snow' ? 1 : randomSeed()); };
$('hex-sym').onchange = () => { hexRunning = true; hexNew(hexSeed); };
$('hex-new').onclick = () => { hexRunning = true; hexNew(randomSeed()); };
$('hex-play').onclick = () => { hexRunning = !hexRunning; hexRun(); };
$('hex-save').onclick = () => savePicture($('hex-view'), `subit-trit-hex-${$('hex-kind').value}-${hexSeed}-${hex.t}.png`);
$('palette').addEventListener('change', () => { if (hex && !$('tab-hex').hidden) hexDraw(); });

// Ілюзії: куби оновлюються раз на секунду з плавним переходом; спіраль повільно втягує в центр.
const illusion = { raf: 0, playing: !matchMedia('(prefers-reduced-motion: reduce)').matches, cubes: null, cubeKey: '', spiral: null, spiralKey: '', zoom: 0, last: 0, since: 0, before: null, seed: 7 };
const CUBE_RULE = { kind: 'cycle', L: 3, thr: 1, block: 2 };
const luma = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
function newCubes() {
  const R = +$('illusion-size').value, view_ = $('illusion-view');
  illusion.cubeKey = `${R}:${illusion.seed}`;
  illusion.cubes = { ...cubeMap(R, view_.width), w: createHex(R, CUBE_RULE, illusion.seed, 12) };
  illusion.before = illusion.cubes.w.s; illusion.since = 0;
}
// Зграя: три тони так, що сусіди різні; автомат іноді підфарбовує рибу четвертим.
const school = { s: null, before: null, seed: 0 };
function newSchool() {
  let r = illusion.seed;
  school.seed = illusion.seed;
  school.s = school.before = Uint8Array.from({ length: SCHOOL * SCHOOL }, () => { r = (r * 48271) % 2147483647; return r % 3; });
}
const isFish = () => ['fish', 'meta'].includes($('illusion-kind').value);
function drawFish(size, img, mix_) {
  if (school.seed !== illusion.seed) newSchool();
  const pal = [...PALETTES[$('palette').value]].sort((a, b) => luma(b) - luma(a)), tones = [pal[0], pal[1], pal[pal.length - 1]], accent = pal[2];
  const wrap = (v) => ((v % SCHOOL) + SCHOOL) % SCHOOL;
  const color = (j, k) => {
    const i = wrap(j) * SCHOOL + wrap(k), base = tones[(((k - j) % 3) + 3) % 3];
    const share = 0.55 * ((school.before[i] === 0 ? 1 - mix_ : 0) + (school.s[i] === 0 ? mix_ : 0));
    return base.map((v, c) => v + (accent[c] - v) * share);
  };
  const meta = $('illusion-kind').value === 'meta', cols = { 4: 3, 6: 4, 10: 6 }[$('illusion-size').value];
  fishFrame(size, { cols, shift: illusion.zoom, meta, color }, img.data);
}
// Коло: повільна розмітка рахується раз і повертається полотном; «пливуть» перераховує її щокадру в меншому розмірі.
const ring = { grid: null, s: null, before: null, seed: 0, map: null, canvas: null, img: null, spin: 0, glide: 0 };
function newRing() {
  ring.grid ??= tiles();
  let r = illusion.seed;
  ring.seed = illusion.seed;
  ring.s = ring.before = Uint8Array.from(ring.grid.list, () => { r = (r * 48271) % 2147483647; return r % 3; });
}
function ringTick() {
  const next = circleTick(ring.grid, ring.s);
  if (next.every((v, i) => v === ring.s[i])) { illusion.seed = randomSeed(); newRing(); return; }
  ring.before = ring.s; ring.s = next;
}
const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
function drawCircle(x, size, mix_) {
  if (ring.seed !== illusion.seed) newRing();
  const glide = $('illusion-motion').value === 'glide', n = glide ? 360 : size;
  if (ring.canvas?.width !== n) {
    ring.canvas = document.createElement('canvas'); ring.canvas.width = ring.canvas.height = n;
    ring.img = ring.canvas.getContext('2d').createImageData(n, n); ring.map = null;
  }
  if (glide || !ring.map) ring.map = circleMap(n, ring.grid, glide ? { shift: 0.9 * Math.sin(ring.glide), spin: ring.spin } : {});
  const [light, a, b, dark] = [...PALETTES[$('palette').value]].sort((p, q) => luma(q) - luma(p));
  circlePaint(ring.map, (i, depth, sector) => {
    const bg = depth % 2 ? dark : light, other = depth % 2 ? light : dark;
    if (sector % 2) return [bg, other];
    const tones = depth % 2 ? [a, b, light] : [a, b, dark];
    return [bg, mix(tones[ring.before[i] ?? 0], tones[ring.s[i] ?? 0], mix_)];
  }, ring.img.data);
  ring.canvas.getContext('2d').putImageData(ring.img, 0, 0);
  x.fillStyle = 'rgb(6,8,12)'; x.fillRect(0, 0, size, size);
  x.save(); x.translate(size / 2, size / 2); if (!glide) x.rotate(ring.spin);
  x.drawImage(ring.canvas, -size / 2, -size / 2, size, size); x.restore();
}
function drawIllusion(mix_ = 1) {
  const cv_ = $('illusion-view'), x = cv_.getContext('2d'), size = cv_.width, img = x.createImageData(size, size);
  if ($('illusion-kind').value === 'circle') { drawCircle(x, size, mix_); return; }
  if ($('illusion-kind').value === 'spiral') {
    const key = $('illusion-twist').value;
    if (illusion.spiralKey !== key) { illusion.spiralKey = key; illusion.spiral = spiralMap(size, ...key.split(',').map(Number)); }
    spiralFrame(illusion.spiral, target, n, illusion.zoom, img.data);
  } else if (isFish()) {
    drawFish(size, img, mix_);
  } else {
    if (illusion.cubeKey !== `${$('illusion-size').value}:${illusion.seed}`) newCubes();
    const { cell, face, edge, w: c } = illusion.cubes, pal = [...PALETTES[$('palette').value]].sort((a, b) => luma(b) - luma(a));
    // три тони: найсвітліший, середній і найтемніший колір палітри
    const tones = [pal[0], pal[1], pal[pal.length - 1]];
    for (let k = 0; k < cell.length; k++) {
      const i = cell[k], o = k * 4;
      let color = [6, 8, 12];
      if (i >= 0) {
        const a = tones[(face[k] + illusion.before[i]) % 3], b = tones[(face[k] + c.s[i]) % 3];
        color = edge[k] ? [10, 10, 16] : a.map((v, j) => v + (b[j] - v) * mix_);
      }
      img.data[o] = color[0]; img.data[o + 1] = color[1]; img.data[o + 2] = color[2]; img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
}
function illusionFrame(now) {
  illusion.raf = requestAnimationFrame(illusionFrame);
  const step = now - illusion.last;
  if (step < 40) return;
  illusion.last = now;
  const dt = Math.min(0.1, step / 1000);
  if ($('illusion-kind').value === 'spiral') { illusion.zoom += dt * 0.25; drawIllusion(); return; }
  illusion.since += dt;
  if ($('illusion-kind').value === 'circle') {
    ring.spin += dt * 0.07; ring.glide += dt * 0.22;
    if (ring.s && illusion.since >= 2) { ringTick(); illusion.since = 0; }
    drawIllusion(Math.min(1, illusion.since / 1.2));
    return;
  }
  if (isFish()) {
    illusion.zoom += dt * 0.12;
    if (school.s && illusion.since >= 2) { school.before = school.s; school.s = schoolTick(school.s); illusion.since = 0; }
    drawIllusion(Math.min(1, illusion.since / 1.2));
    return;
  }
  if (!illusion.cubes) newCubes();
  if (illusion.since >= 1.4) {
    const c = illusion.cubes.w;
    illusion.before = c.s; illusion.since = 0;
    // якщо хвиля згасла, починається інша
    if (!tickHex(c, CUBE_RULE)) { illusion.seed++; newCubes(); }
  }
  drawIllusion(Math.min(1, illusion.since / 0.9));
}
function illusionStop() { cancelAnimationFrame(illusion.raf); illusion.raf = 0; }
function illusionRun() {
  illusionStop();
  $('illusion-play').textContent = illusion.playing ? '❚❚ Пауза' : '▶ Пуск';
  drawIllusion();
  if (illusion.playing) { illusion.last = performance.now(); illusion.raf = requestAnimationFrame(illusionFrame); }
}
function illusionShow(on) { if (on) illusionRun(); else illusionStop(); }
function illusionRows() {
  const spiral = $('illusion-kind').value === 'spiral', circle = $('illusion-kind').value === 'circle';
  $('illusion-motion-row').hidden = !circle;
  $('illusion-size-row').hidden = spiral || circle; $('illusion-twist-row').hidden = !spiral; $('illusion-new').hidden = spiral;
  $('illusion-new').textContent = isFish() || circle ? 'Нові кольори' : 'Новий';
}
$('illusion-kind').onchange = () => { illusionRows(); illusion.playing = true; illusionRun(); };
$('illusion-size').onchange = $('illusion-twist').onchange = $('illusion-motion').onchange = illusionRun;
$('illusion-new').onclick = () => { illusion.seed = randomSeed(); illusion.playing = true; illusionRun(); };
$('illusion-play').onclick = () => { illusion.playing = !illusion.playing; illusionRun(); };
$('illusion-save').onclick = () => savePicture($('illusion-view'), `subit-trit-illusion-${$('illusion-kind').value}.png`);
$('palette').addEventListener('change', () => { if (!$('tab-illusion').hidden) drawIllusion(); });
illusionRows();

// Пошук: фоновий потік дає чотири живі кандидати; вибраний стає батьком наступних чотирьох.
let worker = null, parent = null;
function thumb(g, frame) {
  const pal = PALETTES[g.palette], colors = g.kind === 'cycle' ? wheel(pal, g.L) : pal;
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = SIZE;
  const data = x.createImageData(SIZE, SIZE);
  frame.forEach((q, i) => { data.data.set(colors[q], i * 4); data.data[i * 4 + 3] = 255; });
  x.putImageData(data, 0, 0); return c;
}
const describe = (g) => (g.kind === 'gen' ? `народження ${g.b}/${g.s || '—'}` : g.kind === 'cycle' ? `${g.L} фаз, поріг ${g.thr}` : `поріг ${g.thr}${g.back ? ` і ${g.back}` : ''}`) + `, ${g.moore ? 'квадрат' : 'ромб'} ${g.r}`;
function stopSearch() { worker?.terminate(); worker = null; }
function search(from = null) {
  stopSearch(); parent = from;
  $('found').replaceChildren();
  $('search-status').textContent = 'Шукаю…';
  try { worker = new Worker(new URL('./search.worker.mjs', import.meta.url), { type: 'module' }); }
  catch { $('search-status').textContent = 'Браузер не дозволяє фоновий пошук.'; return; }
  let shown = 0;
  worker.onmessage = ({ data }) => {
    if (data.genome) {
      shown++;
      const b = document.createElement('button'), label = document.createElement('span');
      b.type = 'button'; label.textContent = describe(data.genome);
      b.append(thumb(data.genome, data.frame), label);
      b.onclick = () => {
        openFind(data.genome);
        $('viewport').scrollIntoView({ block: 'nearest' });
        search(data.genome);
      };
      $('found').append(b);
    } else if (data.done) { stopSearch(); $('search-status').textContent = data.found ? `Готово: ${data.found} із ${data.tried} перевірених. Торкніться найкращої.` : 'Нічого не пройшло відсів. Спробуйте ще раз.'; }
    else $('search-status').textContent = `Шукаю… перевірено ${data.tried}, знайдено ${shown}.`;
  };
  worker.onerror = () => { stopSearch(); $('search-status').textContent = 'Пошук не запустився.'; };
  worker.postMessage({ parent: from, seed: (Math.random() * 2 ** 31) | 0 });
}
// Відкрити знахідку на головному полі тим самим розміром і на тому самому такті, що й мініатюру.
function openFind(g) {
  p = ruleFrom(ruleOf(g));
  $('corotate').checked = false; $('size').value = SIZE; $('init').value = g.init; $('seed').value = g.seed;
  $('fold').value = '1'; $('relief').checked = false; $('lead').checked = false; $('palette').value = g.palette; $('speed').value = g.kind === 'gen' ? '6' : '12';
  undo = []; setView('0'); sync(); reset(); mark(''); $('current').textContent = 'Знахідка';
  warmUp(TICKS); $('preset-note').textContent = `Знахідка: ${describe(g)}.`;
}
const pick = (list) => list[Math.floor(Math.random() * list.length)];
$('kaleido-new').onclick = () => {
  // лише пресети, де насіння міняє картину
  apply(pick(KALEIDO.filter((id) => ['random', 'blocks'].includes(PRESETS[id][3]))), true);
  $('seed').value = 1 + Math.floor(Math.random() * 99999);
  $('palette').value = pick(['jewel', 'frost', 'autumn', 'twilight']);
  legend(); reset(false, true); warmUp(PRESETS[chosen][5].warm);
  $('current').textContent = 'Новий калейдоскоп';
  $('preset-note').textContent = `Новий калейдоскоп: ${PRESETS[chosen][0]}, насіння ${$('seed').value}. Сподобався — збережіть.`;
};
$('search-new').onclick = () => search();
$('search-more').onclick = () => search(parent);
$('keep').onclick = () => {
  const list = saved(), name = `Знахідка ${list.filter((x) => x.name.startsWith('Знахідка')).length + 1}`;
  const ok = store([...list.filter((x) => x.name !== name), { name, hash: toHash(), pic: snapshot() }].slice(-30));
  $('search-status').textContent = ok ? `Збережено: «${name}» (вкладка «Пресети»).` : 'Браузер не дозволяє зберегти.';
  drawSaved();
};

// Запис відео: кадри поля збільшуються на окреме полотно, яке читає MediaRecorder.

$('record-row').hidden = !MIME;
function filmFrame() {
  if (!film) return;
  film.x.imageSmoothingEnabled = $('smooth').checked;
  film.x.drawImage(cv, 0, 0, film.c.width, film.c.height);
}
$('record').onclick = () => {
  if (film) return film.recorder.stop();
  const c = document.createElement('canvas'); c.width = c.height = 720;
  const x = c.getContext('2d'), chunks = [];
  try {
    film = { c, x }; filmFrame();
    const recorder = new MediaRecorder(c.captureStream(30), { mimeType: MIME, videoBitsPerSecond: 8e6 });
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      clearTimeout(film.timer); film = null;
      const type = MIME.split(';')[0];
      clip = new File(chunks, `subit-trit-${w.t}.${type.split('/')[1]}`, { type });
      $('record').textContent = '● Записати 10 с'; $('clip').hidden = false;
    };
    film.recorder = recorder; film.timer = setTimeout(() => recorder.stop(), 10000);
    recorder.start(); setPlay(true); $('clip').hidden = true; $('record').textContent = '■ Зупинити запис';
  } catch { film = null; flash('record', 'Запис недоступний'); }
};
// окрема кнопка: меню «Поділитися» відкривається лише зі свіжого дотику
$('clip').onclick = () => saveFile(clip);

fromHash(); remember(); soften(); setView(view); sync(); restore(); setPlay(playing); drawSaved();
if (location.hash.length < 2) apply(KALEIDO[0]); else mark('');
for (const id of ['trail', 'brush']) $(id).nextElementSibling.textContent = $(id).value;
requestAnimationFrame(function loop(ts) {
  const speed = rate(), frame = 1000 / Math.min(speed, 30), dt = Math.min(100, ts - before);
  before = ts;
  // під обмеженням кадр не коротший за заданий: інакше тактів було б більше за межу
  if (warming) warmStep();
  else if (playing && !document.hidden && ts - last >= frame - (speed < +$('speed').value || speed <= 6 ? 0 : 4)) {
    last = ts;
    const start = performance.now();
    // швидкі режими: кілька тактів на кадр, але не довше 40 мс, щоб дотики лишалися чутливими
    let left = Math.max(1, Math.round((speed * frame) / 1000));
    do advance(1, false); while (--left > 0 && performance.now() - start < 40 && playing);
    draw(true);
  }
  blend(dt);
  filmFrame();
  requestAnimationFrame(loop);
});
// У вбудованому режимі шапка зайва; при закритті модуля зупиняємося.
if (window.parent !== window) document.querySelector('body > header').hidden = true;
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'mod-close') { stopSearch(); hexStop(); illusionStop(); setSound(false); film?.recorder.stop(); setCalm(false); setPlay(false); setFull(false); clearInterval(show); $('slideshow').value = '0'; } });
