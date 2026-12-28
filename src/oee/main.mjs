// Інтерфейс модуля oee.*
import './style.css';
import { PRESETS, createPreset, defaults } from './registry.mjs';
import { parseMask } from './otca.mjs';

const $ = (id) => document.getElementById(id);
if (window.parent !== window) document.querySelector('body > header').hidden = true;
const canvas = $('c'), ctx = canvas.getContext('2d');
const RECREATE = new Set(['R', 'size', 'mode', 'init', 'types']);
let preset = PRESETS[0], params = defaults(preset), engine = null, image = null, running = true, speed = preset.speed, last = 0, lastStats = 0, dirty = true;

const fail = (e) => { running = false; engine = null; $('err').textContent = `${preset.id}: ${e.message}`; $('err').hidden = false; syncPlay(); };
const guard = (fn) => { try { fn(); } catch (e) { fail(e); } };
const syncPlay = () => { $('play').textContent = running ? '❚❚' : '▶'; $('play').setAttribute('aria-label', running ? 'Пауза' : 'Грати'); };
const seed = () => Math.max(0, Math.floor(+$('seed').value || 0));

function build() {
  $('err').hidden = true;
  guard(() => {
    engine = createPreset(preset.id, seed(), params);
    canvas.width = engine.width; canvas.height = engine.height;
    image = ctx.createImageData(engine.width, engine.height);
    draw(); showStats();
  });
}
function draw() { engine.render(image.data, params.view); ctx.putImageData(image, 0, 0); dirty = false; }
function showStats() {
  const s = engine.stats(), f = (v, d) => v.toFixed(d);
  $('m-tick').textContent = engine.tick; $('m-change').textContent = f(s.change, 4); $('m-novelty').textContent = f(s.novelty, 2);
  $('m-complexity').textContent = Math.round(s.complexity); $('m-ecology').textContent = f(s.ecology, 2); $('m-inter').textContent = s.interactions;
}
// близько 30 кадрів за секунду; за один кадр не більше 24 мс обчислень
function frame(t) {
  requestAnimationFrame(frame);
  if (!engine || t - last < 30) return;
  last = t;
  guard(() => {
    if (running) {
      const start = performance.now();
      for (let i = 0; i < speed && performance.now() - start < 24; i++) engine.step();
      dirty = true;
    }
    if (dirty) draw();
    if (t - lastStats >= 250) { lastStats = t; showStats(); }
  });
}

function setParam(key, value) {
  params[key] = value;
  if (RECREATE.has(key) || !engine) return build();
  guard(() => { if (key === 'mask') engine.setMask(value); else if (key !== 'view') engine.params[key] = value; dirty = true; });
}
function control(p) {
  if (p.type === 'mask') return maskEditor(p);
  const label = document.createElement('label'); label.textContent = p.label;
  if (p.type === 'select') {
    const s = document.createElement('select'); s.dataset.key = p.key;
    for (const o of p.options) s.add(new Option(o, o, false, o === params[p.key]));
    s.onchange = () => { setParam(p.key, typeof p.value === 'number' ? +s.value : s.value); if (p.key === 'mask') buildParams(); };
    label.append(s);
  } else {
    const i = document.createElement('input'), out = document.createElement('output');
    Object.assign(i, { type: 'range', min: p.min, max: p.max, step: p.step, value: params[p.key] });
    out.textContent = params[p.key];
    i.oninput = () => { out.textContent = i.value; };
    i.onchange = () => setParam(p.key, +i.value);
    label.append(i, out);
  }
  return label;
}
function maskEditor(p) {
  const box = document.createElement('div'); box.className = 'bits';
  const title = document.createElement('b'); title.textContent = `${p.label} (${params.mask})`; box.append(title);
  const rule = parseMask(params.mask);
  for (const [field, name] of [['birth', 'Народження'], ['survive', 'Виживання']]) {
    const span = document.createElement('span'); span.textContent = name; box.append(span);
    for (let n = 0; n <= 8; n++) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = n;
      b.setAttribute('aria-pressed', !!(rule[field] >> n & 1)); b.setAttribute('aria-label', `${name} ${n}`);
      b.onclick = () => {
        const next = { ...rule, [field]: rule[field] ^ (1 << n) };
        const digits = (m) => [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((k) => m >> k & 1).join('');
        setParam('mask', `B${digits(next.birth)}/S${digits(next.survive)}`); buildParams();
      };
      box.append(b);
    }
  }
  return box;
}
function buildParams() {
  $('desc').textContent = `${preset.id} · ${preset.desc}`;
  $('params').replaceChildren(...preset.params.map(control));
}
function choose(p) {
  preset = p; params = defaults(p); speed = p.speed; running = true;
  $('speed').value = speed; $('speed-v').textContent = speed;
  for (const b of $('presets').children) b.setAttribute('aria-pressed', b.dataset.id === p.id);
  syncPlay(); buildParams(); build();
}

for (const p of PRESETS) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = p.name; b.dataset.id = p.id;
  b.onclick = () => choose(p);
  $('presets').append(b);
}
$('play').onclick = () => { if (!engine) build(); running = !running; syncPlay(); };
$('step').onclick = () => { if (!engine) return; running = false; syncPlay(); guard(() => { engine.step(); draw(); showStats(); }); };
$('reset').onclick = build;
$('seed').onchange = build;
$('speed').oninput = () => { speed = +$('speed').value; $('speed-v').textContent = speed; };
$('save').onclick = () => guard(() => {
  const snapshot = { module: 'oee', preset: preset.id, seed: seed(), params, tick: engine.tick, metrics: engine.stats(), stateHash: engine.hash() };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
  a.download = `${preset.id.replace('.', '-')}-seed${snapshot.seed}-t${snapshot.tick}.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
canvas.addEventListener('pointerdown', (e) => {
  if (!engine) return;
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / canvas.width, r.height / canvas.height);
  const x = (e.clientX - r.left - (r.width - canvas.width * k) / 2) / k, y = (e.clientY - r.top - (r.height - canvas.height * k) / 2) / k;
  if (x >= 0 && y >= 0 && x < canvas.width && y < canvas.height) guard(() => { engine.touch(Math.floor(x), Math.floor(y)); dirty = true; });
});
// застосунок ховає модуль: зупиняємо обчислення
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'mod-close') { running = false; syncPlay(); } });
choose(preset);
requestAnimationFrame(frame);
