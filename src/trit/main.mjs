import './style.css';
import { BITS, NAMES, code, createCycle, createWorld, cycleIndex, tick, tritOf } from './core.mjs';
import { PALETTES, effectiveRate, wheel } from './look.mjs';
import { SIZE, TICKS, ruleOf } from './evolve.mjs';

const $ = (id) => document.getElementById(id);
const cv = $('stage'), cx = cv.getContext('2d'), hx = $('history').getContext('2d');
const AX = ['WHO', 'WHERE', 'WHEN'];
const BASE = { r: 2, moore: false, threshold: [3, 3, 3], back: [0, 0, 0], gate: 0, dir: [1, 1, 1], on: [true, true, true], noise: 0, wall: false };
// назва, опис, зміни правила відносно BASE, початковий стан, обертання фону, вигляд
const Q1 = { r: 1, moore: true, threshold: [3, 3, 3] }, TWO = { moore: true, threshold: [5, 5, 5], back: [7, 7, 7] };
const FOSSIL = { moore: true, threshold: [9, 9, 9] };
// warm: стільки тактів проходить до першого кадру, щоб спіралі вже були закручені.
const look = (palette, speed, seed = 99, warm = 0) => ({ palette, speed: String(speed), seed, size: '128', warm });
const PRESETS = {
  whirl: ['Великий вир', 'Одна спіраль на все поле.', { cycle: 16, moore: true, threshold: [3, 3, 3], wall: true }, 'giant', false, look('lagoon', 12, 99, 100)],
  shell: ['Мушля', 'Тугий шестикутний сувій від центру.', { threshold: [3, 3, 3], wall: true }, 'giant', false, look('ember', 8, 99, 100)],
  galaxy: ['Галактика', 'Три широкі рукави навколо спільного ядра.', { cycle: 16, moore: true, threshold: [3, 3, 3], wall: true }, 'galaxy', false, look('calm', 12, 99, 120)],
  meander: ['Меандр', 'Шістнадцять квадратних спіралей, мов грецький орнамент.', { cycle: 8, r: 1, moore: true, threshold: [1, 1, 1] }, 'grid', false, look('ember', 8, 99, 100)],
  curly: ['Кучері', 'Сітка малих круглих завитків.', { r: 1, moore: true, threshold: [3, 3, 3] }, 'grid', false, look('lagoon', 8, 99, 100)],
  towers: ['Нічні вежі', 'Тонкі квадратні витки на темному тлі.', { r: 1, moore: true, gen: { b: '12345678', s: '' } }, 'galaxy', false, look('night', 6, 99, 80)],
  nebula: ['Туманності', 'Шістнадцять фаз: широкі мʼякі спіралі з плавними переходами.', { cycle: 16, moore: true, threshold: [3, 3, 3] }, 'vortex', false, look('calm', 12, 99, 100)],
  aurora: ['Сяйво', 'Шістнадцять фаз із шуму: хвилі, що переливаються.', { cycle: 16, moore: true, threshold: [2, 2, 2] }, 'random', false, look('lagoon', 12, 99, 120)],
  eight: ['Восьмиколірні вири', 'Десятки малих спіралей із восьми фаз.', { cycle: 8, moore: true, threshold: [3, 3, 3] }, 'random', false, look('calm', 12, 99, 100)],
  carpet: ['Килим', 'Чотири квадратні спіралі з восьми фаз.', { cycle: 8, threshold: [2, 2, 2] }, 'vortex', false, look('calm', 12, 99, 100)],
  labyrinth: ['Лабіринт спіралей', 'Збуджуване середовище: тонкі квадратні витки.', { r: 1, moore: true, gen: { b: '12345678', s: '' } }, 'blocks', false, look('night', 6, 99, 60)],
  sparks: ['Іскри', 'Правило Star Wars на темному тлі, дзеркальний старт.', { r: 1, moore: true, gen: { b: '2', s: '345' } }, 'mirror', false, look('night', 6)],
  scrolls: ['Шестикутні сувої', 'Чотири великі спіралі обертаються без кінця.', {}, 'vortex', false, look('calm', 8, 99, 80)],
  woven: ['Плетені сувої', 'Квадратні спіралі з тканою фактурою.', { back: [4, 4, 4] }, 'vortex', false, look('calm', 8, 99, 80)],
  twin: ['Два сувої', 'Повільні широкі витки в глибоких кольорах.', FOSSIL, 'duo', false, look('twilight', 6, 99, 80)],
  curls: ['Завитки', 'Багато малих спіралей, що виростають із квадратів.', Q1, 'blocks', false, look('calm', 12)],
  continents: ['Материки', 'Великі спокійні області з рваними берегами.', FOSSIL, 'random', false, look('twilight', 6, 99, 150)],
  silk: ['Шовкові стрічки', 'Хвилясті смуги з дрібним мерехтливим зерном.', TWO, 'random', false, look('calm', 8)],
  rosette: ['Розетка', 'Калейдоскоп із восьми фаз: кільця завитків навколо центру.', { cycle: 8, moore: true, threshold: [3, 3, 3] }, 'kaleido', false, look('ember', 12, 1, 250)],
  ornament: ['Живий орнамент', 'Квадратні меандри з восьмикратною симетрією.', { cycle: 8, threshold: [2, 2, 2] }, 'kaleido', false, look('calm', 12, 7, 300)],
  snow: ['Мандала', 'Симетричні спіральні кола, що дихають без кінця.', { cycle: 8, r: 3, threshold: [3, 3, 3] }, 'kaleido', false, look('lagoon', 12, 1, 250)],
  wings: ['Крила', 'Великі дзеркальні спіралі.', { cycle: 8, r: 3, moore: true, threshold: [5, 5, 5] }, 'mirror', false, look('calm', 12, 7, 250)],
  layers: ['Порядок над хаосом', 'Ієрархія: вісь WHO впорядкована, керовані осі майже хаотичні. Перемикайте осі.', { tables: '++-+++00-+0++--++++0+-+--+-0+++---+---000++-+++--0-+000++0-0-+++00000000000000000+000000000+0000000000000000000+0-00000000-000-000+0000000000000000000000-000000000+000000+000000+-0000000000000', link: 'h' }, 'random', true],
  shores: ['Широкі береги', 'Ієрархія: великі області на WHO, дрібна фактура на інших осях.', { tables: '++++++00-+00+--++++0+-+--+-0+++---+---000++-+++--0-+000++0-0-+++00000000000000000+000000000+0000000000000000000+0-00000000-0000000+00000000000000000000000000000000+000000000000++-0000000000000', link: 'h' }, 'random', true],
  clouds: ['Хмари', 'Квадрат r=3: плавні різнокольорові потоки. Дивіться «Разом».', { r: 3, moore: true, threshold: [9, 9, 9], back: [10, 10, 10] }],
  patches: ['Клапті', 'Звʼязок осей і кроки назад: рухомі плями.', { threshold: [3, 3, 3], back: [3, 3, 3], gate: 1 }],
  duo: ['Два вири', 'Два спіральні центри з протилежним напрямком.', {}, 'duo'],
  swirls: ['Багато вирів', 'Квадрат r=1, поріг 3, старт із квадратів: десятки спіралей.', { r: 1, moore: true, threshold: [3, 3, 3] }, 'blocks'],
  front: ['Хвиля проти шуму', 'Ліворуч шум, праворуч смуги: хто кого поглине.', {}, 'halves'],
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
const BEAUTY = ['nebula', 'rosette', 'whirl', 'scrolls', 'snow', 'meander', 'galaxy', 'eight', 'ornament', 'sparks', 'shell', 'aurora', 'woven', 'wings', 'curly', 'twin', 'carpet', 'towers', 'curls', 'labyrinth', 'continents', 'silk'];
const GROUPS = [
  ['Краса', BEAUTY],
  ['Хвилі й спіралі', ['spiral', 'duo', 'vortex', 'swirls', 'front', 'wall', 'noisy', 'weave', 'seed']],
  ['Осі й кольори', ['layers', 'shores', 'clouds', 'patches']],
  ['Тривалі (знайдені пошуком)', ['fronts', 'wander', 'coast', 'islands', 'tides', 'boil', 'lace', 'twill']],
  ['Візерунки', ['stripes', 'two', 'maze', 'mixed', 'gate', 'chiral']],
];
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

const rate = () => effectiveRate(+$('speed').value, $('palette').value, view, $('limit').checked);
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
  if (sel >= 0) d.set([255, 255, 255, 255], sel * 4);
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

function reset(soft = false) {
  unzoom();
  const keep = soft && n === +$('size').value && shown;
  n = +$('size').value;
  if (!keep) { cv.width = cv.height = n; img = cx.createImageData(n, n); target = new Uint8ClampedArray(n * n * 4); shown = new Float32Array(n * n * 4); }
  dissolve = keep ? performance.now() + 2500 : 0;
  const seed = Number($('seed').value) || 99;
  w = p.cycle ? createCycle(n, seed, $('init').value, p.cycle) : createWorld(n, seed, $('init').value);
  sel = -1; history = []; bg = [0, 0, 0]; drift = [0, 0, 0]; age = new Uint8Array(n * n).fill(255); signature = ''; attractor = ''; $('cell').textContent = 'Торкніться клітини на полі.'; draw(!!keep);
}
const setPlay = (v) => { playing = v; $('play').textContent = v ? '❚❚ Пауза' : '▶ Пуск'; };

// Налаштування в адресі: тільки відомі поля в дозволених межах.
const SELECTS = ['size', 'init', 'seed', 'speed', 'palette', 'trail', 'brush', 'fade'];
const packed = () => (p.tables ? { ...p, table: undefined, tables: p.tables.map(tableString).join('') } : p.table ? { ...p, table: tableString(p.table) } : p);
function toHash() {
  return '#' + encodeURIComponent(JSON.stringify({ p: packed(), view, corotate: $('corotate').checked, ui: Object.fromEntries(SELECTS.map((id) => [id, $(id).value])) }));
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
    el.append(head, text); box.append(el);
  }
  $('presets').append(h, box);
}
// Пресет «Краси» задає вигляд; інші повертають те, що вибрав користувач.
const LOOK = ['palette', 'speed', 'size'];
let own = {};
const remember = () => { own = Object.fromEntries(LOOK.map((id) => [id, $(id).value])); };
function apply(id, soft = false) {
  const [, note, change, init = 'random', corotate = false, style = {}] = PRESETS[id];
  for (const key of LOOK) $(key).value = style[key] ?? own[key];
  legend();
  $('corotate').checked = corotate;
  p = ruleFrom(change);
  undo = []; editAxis = 0; $('init').value = init; $('seed').value = style.seed ?? 99; $('preset-note').textContent = note; sync(); reset(soft); mark(id); setPlay(playing);
  if (style.warm) { advance(style.warm, false); draw(soft); }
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
function drawSaved() {
  $('saved').replaceChildren(...saved().map((x, i) => {
    const li = document.createElement('li'), open = document.createElement('button'), del = document.createElement('button');
    open.type = del.type = 'button'; open.textContent = x.name; open.dataset.open = i; del.textContent = '✕'; del.dataset.del = i;
    del.setAttribute('aria-label', `Видалити «${x.name}»`);
    li.append(open, del); return li;
  }));
}
$('save').onclick = () => {
  const list = saved(), name = $('save-name').value.trim() || `Моє ${list.length + 1}`;
  const ok = store([...list.filter((x) => x.name !== name), { name, hash: toHash() }].slice(-30));
  $('preset-note').textContent = ok ? `Збережено: ${name}.` : 'Браузер не дозволяє зберегти.';
  $('save-name').value = ''; drawSaved();
};
$('saved').onclick = (e) => {
  const list = saved(), { open, del } = e.target.dataset;
  if (del !== undefined) { store(list.filter((_, i) => i !== +del)); drawSaved(); return; }
  if (open === undefined || !list[+open]) return;
  fromHash(list[+open].hash); remember(); setView(view); sync(); reset(); mark(''); $('current').textContent = list[+open].name;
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

// Споглядання: лише поле, картини «Краси» змінюють одна одну через розчинення.
let calm = 0, wasPlaying = true;
const inCalm = () => document.body.classList.contains('calm');
function setCalm(on) {
  if (on === inCalm()) return;
  clearInterval(calm);
  if (on) {
    wasPlaying = playing; clearInterval(show); $('slideshow').value = '0';
    document.body.classList.add('calm'); setFull(true); setView('0');
    if (!BEAUTY.includes(chosen)) apply(BEAUTY[0], true);
    setPlay(true);
    calm = setInterval(() => { if (!document.hidden) apply(BEAUTY[(BEAUTY.indexOf(chosen) + 1) % BEAUTY.length], true); }, 30000);
  } else { document.body.classList.remove('calm'); setFull(false); setPlay(wasPlaying); }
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
function place() {
  const size = cv.offsetWidth;
  zoom = Math.min(8, Math.max(1, zoom));
  tx = Math.min(0, Math.max(size * (1 - zoom), tx)); ty = Math.min(0, Math.max(size * (1 - zoom), ty));
  cv.style.transform = zoom === 1 ? '' : `translate(${tx}px,${ty}px) scale(${zoom})`;
  $('unzoom').hidden = zoom === 1; $('unzoom').textContent = `${zoom.toFixed(1)}× ✕`;
  port.classList.toggle('grab', zoom > 1 || $('tool').value !== 'inspect');
}
function unzoom() { zoom = 1; tx = ty = 0; place(); }
function zoomAt(next, x, y) { const k = Math.min(8, Math.max(1, next)) / zoom; tx = x - (x - tx) * k; ty = y - (y - ty) * k; zoom *= k; place(); }
const local = (e) => { const r = cv.parentElement.getBoundingClientRect(); return [e.clientX - r.left - cv.offsetLeft, e.clientY - r.top - cv.offsetTop]; };
function cellAt(e) {
  const r = cv.getBoundingClientRect(), pos = (v, len) => Math.max(0, Math.min(n - 1, Math.floor((v / len) * n)));
  return [pos(e.clientX - r.left, r.width), pos(e.clientY - r.top, r.height)];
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
  } else if ($('tool').value !== 'inspect') paintAt(e);
  else if (zoom > 1) { tx += now[0] - was[0]; ty += now[1] - was[1]; place(); }
});
function lift(e, cancelled) {
  if (!fingers.delete(e.pointerId)) return;
  if (fingers.size < 2) pinch = null;
  if (inCalm()) { if (!cancelled && !fingers.size && moved <= 8) setCalm(false); return; }
  if (cancelled || fingers.size || moved > 8 || $('tool').value !== 'inspect') return;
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
$('png').onclick = async () => {
  snap();
  const big = document.createElement('canvas'); big.width = big.height = n * Math.max(6, Math.ceil(1024 / n));
  const b = big.getContext('2d'); b.imageSmoothingEnabled = false; b.drawImage(cv, 0, 0, big.width, big.height);
  const name = `subit-trit-${w.t}.png`, blob = await new Promise((ok) => big.toBlob(ok, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  // на iPhone та iPad меню «Поділитися» дає зберегти у Фото
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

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
  $('palette').value = g.palette; $('speed').value = g.kind === 'gen' ? '6' : '12';
  undo = []; setView('0'); sync(); reset(); mark(''); $('current').textContent = 'Знахідка';
  advance(TICKS, false); draw(); $('preset-note').textContent = `Знахідка: ${describe(g)}.`;
}
$('search-new').onclick = () => search();
$('search-more').onclick = () => search(parent);
$('keep').onclick = () => {
  const list = saved(), name = `Знахідка ${list.filter((x) => x.name.startsWith('Знахідка')).length + 1}`;
  const ok = store([...list.filter((x) => x.name !== name), { name, hash: toHash() }].slice(-30));
  $('search-status').textContent = ok ? `Збережено: «${name}» (вкладка «Пресети»).` : 'Браузер не дозволяє зберегти.';
  drawSaved();
};

// Запис відео: кадри поля збільшуються на окреме полотно, яке читає MediaRecorder.
const MIME = window.MediaRecorder && HTMLCanvasElement.prototype.captureStream
  ? ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) : null;
let film = null, clip = null;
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
$('clip').onclick = async () => {
  if (navigator.canShare?.({ files: [clip] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [clip] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(clip); a.download = clip.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

fromHash(); remember(); soften(); setView(view); sync(); reset(); setPlay(playing); drawSaved();
if (location.hash.length < 2) apply(BEAUTY[0]); else mark('');
for (const id of ['trail', 'brush']) $(id).nextElementSibling.textContent = $(id).value;
requestAnimationFrame(function loop(ts) {
  const speed = rate(), frame = 1000 / Math.min(speed, 30), dt = Math.min(100, ts - before);
  before = ts;
  // під обмеженням кадр не коротший за заданий: інакше тактів було б більше за межу
  if (playing && !document.hidden && ts - last >= frame - (speed < +$('speed').value || speed <= 6 ? 0 : 4)) {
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
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'mod-close') { stopSearch(); film?.recorder.stop(); setCalm(false); setPlay(false); setFull(false); clearInterval(show); $('slideshow').value = '0'; } });
