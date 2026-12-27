import './style.css';
import RsiWorker from './worker.mjs?worker&inline';
import recorded from './recorded.json';

const $ = (s) => document.querySelector(s);
// усередині основного застосунку заголовок і посилання назад уже є в його рамці
if (window.parent !== window) document.querySelector('body > header').hidden = true;
const MODES = {
  loop: {
    seed: 3001, range: [3001, 3120],
    intro: 'Крок 22. Задачі трьох рівнів лежать в одному пулі. Система тричі повторює: розв\'язати посильне, виділити з розв\'язків 3 блоки, додати їх як нові операції. Контроль робить один прохід із тим самим бюджетом.',
    arms: [['loop', 'Цикл (3 раунди)'], ['oneShot', 'Один прохід']],
    average: 'У середньому на 120 родинах: цикл 39,3%, один прохід 23,8%. Окрема родина може виглядати інакше.',
  },
  invent: {
    seed: 4001, range: [4001, 4120],
    intro: 'Крок 23. Зовнішніх задач другого рівня система не отримує й додає випадкові поєднання власних блоків. Порівняння: більше блоків з першого раунду та блоки з розв\'язків зовнішніх задач.',
    arms: [['self', 'Власні поєднання'], ['more', 'Ще блоки з раунду 1'], ['external', 'Із зовнішніх задач']],
    average: 'У середньому на 120 родинах: власні поєднання 21,0%, блоки з раунду 1 23,1%, із зовнішніх задач 54,0%.',
  },
};
const COLORS = ['#5cc8c0', '#e6b455', '#b48cff'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let mode = 'loop', worker = null, queue = [], timer = 0, particles = [];

// 6-бітне значення як колір: по два біти на канал (три осі SUBIT)
function heat(table) {
  const bytes = typeof table === 'string' ? Uint8Array.from(atob(table), (c) => c.charCodeAt(0)) : table;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), img = g.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) { const v = bytes[i]; img.data.set([(v & 3) * 85, ((v >> 2) & 3) * 85, ((v >> 4) & 3) * 85, 255], i * 4); }
  g.putImageData(img, 0, 0);
  cv.title = 'Таблиця нової операції 64×64';
  return cv;
}
function blockRow(parent, label, blocks) {
  const row = document.createElement('div'); row.className = 'blocks';
  const s = document.createElement('span'); s.textContent = label; row.append(s);
  for (const b of blocks) row.append(heat(b));
  if (!blocks.length) row.append('нічого нового');
  parent.append(row);
}

const stage = $('#stage'), ctx = stage.getContext('2d');
const bandY = (r) => 140 + r * 72;
function size() {
  const k = devicePixelRatio || 1;
  stage.width = stage.clientWidth * k; stage.height = stage.clientHeight * k;
  ctx.setTransform(k, 0, 0, k, 0, 0);
}
function draw() {
  const w = stage.clientWidth, h = stage.clientHeight;
  ctx.clearRect(0, 0, w, h);
  ctx.font = '11px system-ui'; ctx.fillStyle = '#8996a9'; ctx.fillText('Нерозв\'язані задачі', 10, 16);
  for (let r = 0; r < 3; r++) {
    ctx.strokeStyle = '#222c3a'; ctx.beginPath(); ctx.moveTo(0, bandY(r)); ctx.lineTo(w, bandY(r)); ctx.stroke();
    ctx.fillText(`Розв'язано в раунді ${r + 1}`, 10, bandY(r) + 14);
  }
  for (const p of particles) {
    if (!reduced && !p.done) {
      p.tx = Math.min(w - 8, Math.max(8, p.tx + (Math.random() - 0.5) * 2));
      p.ty = Math.min(bandY(0) - 8, Math.max(24, p.ty + (Math.random() - 0.5) * 2));
    }
    const k = reduced ? 1 : 0.08;
    p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k;
    ctx.fillStyle = COLORS[p.level - 1]; ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, 7); ctx.fill();
  }
  requestAnimationFrame(draw);
}

function reset() {
  clearInterval(timer); queue = []; particles = [];
  worker?.terminate(); worker = null;
  $('#rounds').replaceChildren(); $('#arms').replaceChildren(); $('#verdict').textContent = '';
  for (const [name, title] of MODES[mode].arms) {
    const el = document.createElement('div'); el.className = 'arm'; el.id = 'arm-' + name;
    const head = document.createElement('header'), t = document.createElement('span'), pct = document.createElement('b');
    t.textContent = title; pct.textContent = '–'; head.append(t, pct);
    const lib = document.createElement('div'), cells = document.createElement('div'); cells.className = 'cells';
    for (let i = 0; i < 20; i++) cells.append(document.createElement('i'));
    el.append(head, lib, cells); $('#arms').append(el);
  }
}

function apply(e) {
  const status = $('#status');
  if (e.type === 'pool') {
    const w = stage.clientWidth;
    particles = e.level.map((level) => { const x = 10 + Math.random() * (w - 20), y = 28 + Math.random() * 100; return { level, x, y, tx: x, ty: y }; });
    status.textContent = `У пулі ${e.level.length} задач. Раунд 1…`;
  } else if (e.type === 'round') {
    const w = stage.clientWidth, cols = Math.max(12, Math.floor((w - 20) / 13));
    e.won.forEach((i, n) => Object.assign(particles[i], { done: true, tx: 14 + (n % cols) * 13, ty: bandY(e.r) + 26 + Math.floor(n / cols) * 11 }));
    blockRow($('#rounds'), `Раунд ${e.r + 1}`, e.blocks);
    status.textContent = `Раунд ${e.r + 1}: розв'язано ще ${e.won.length}.`;
  } else if (e.type === 'once') {
    blockRow($('#arm-oneShot').children[1], `${e.solved} задач`, e.blocks);
    status.textContent = `Контроль: один прохід розв'язав ${e.solved} задач пулу. Тестування…`;
  } else if (e.type === 'libs') {
    for (const [name] of MODES.invent.arms) blockRow($(`#arm-${name}`).children[1], 'Блоки', e[name]);
    status.textContent = 'Бібліотеки складено. Тестування…';
  } else if (e.type === 'test') {
    const arm = $(`#arm-${e.name}`); if (!arm) return;
    const cells = arm.querySelectorAll('.cells i');
    cells.forEach((c, i) => { c.className = i < e.ok.length ? (e.ok[i] ? 'ok' : 'no') : ''; c.hidden = i >= e.ok.length; });
    const n = e.ok.filter(Boolean).length;
    arm.querySelector('b').textContent = `${n}/${e.ok.length} · ${Math.round(100 * n / e.ok.length)}%`;
  } else if (e.type === 'done') {
    status.textContent = `Родину ${e.row.seed} завершено.`;
    $('#verdict').textContent = MODES[mode].average;
  } else if (e.type === 'error') status.textContent = 'Помилка обчислення: ' + e.message;
}

function play() {
  const m = MODES[mode], seed = Math.trunc(+$('#seed').value);
  if (!(seed >= m.range[0] && seed <= m.range[1])) { $('#status').textContent = `Введіть номер від ${m.range[0]} до ${m.range[1]}.`; return; }
  reset();
  const rec = recorded[`${mode}:${seed}`];
  if (rec) queue = rec.slice();
  else {
    worker = new RsiWorker();
    worker.onmessage = (ev) => queue.push(ev.data);
    worker.onerror = () => queue.push({ type: 'error', message: 'фоновий потік недоступний; виберіть записану родину' });
    worker.postMessage({ mode, seed });
  }
  $('#status').textContent = rec ? 'Відтворення запису…' : 'Рахую наживо у вашому браузері, це може тривати хвилину й довше…';
  timer = setInterval(() => { const e = queue.shift(); if (e) { apply(e); if (e.type === 'done' || e.type === 'error') clearInterval(timer); } }, reduced ? 100 : 1100);
}

function setMode(next) {
  mode = next;
  const m = MODES[mode];
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('#intro').textContent = m.intro;
  Object.assign($('#seed'), { value: m.seed, min: m.range[0], max: m.range[1] });
  $('#loop-view').hidden = mode !== 'loop';
  reset();
  $('#status').textContent = `Родини ${m.seed}–${m.seed + 2} записані й відтворюються одразу; інші рахуються наживо.`;
  if (mode === 'loop') size();
}

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('#play').addEventListener('click', play);
addEventListener('resize', () => mode === 'loop' && size());
setMode('loop'); size(); draw();
play();
