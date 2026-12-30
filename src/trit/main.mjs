import './style.css';
import { BITS, NAMES, code, createWorld, tick, tritOf } from './core.mjs';

const $ = (id) => document.getElementById(id);
const N = 128, cv = $('stage'), cx = cv.getContext('2d'), img = cx.createImageData(N, N);
const PHASE = [[92, 200, 192], [230, 180, 85], [180, 140, 255], [28, 36, 52]]; // T B F N
const PRESETS = {
  spiral: { r: 2, moore: false, threshold: 3, back: 0, gate: 0, dir: [1, 1, 1] },
  two: { r: 2, moore: true, threshold: 5, back: 7, gate: 0, dir: [1, 1, 1] },
  gate: { r: 2, moore: false, threshold: 3, back: 0, gate: 1, dir: [1, 1, 1] },
  chiral: { r: 2, moore: false, threshold: 3, back: 0, gate: 0, dir: [-1, 1, -1] },
};
let p, w, view = '0', sel = -1, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, last = 0;

function draw() {
  const d = img.data, [a, b, c] = w.s;
  for (let i = 0; i < N * N; i++) {
    let r, g, bl;
    if (view === 'all') [r, g, bl] = [50 + a[i] * 68, 50 + b[i] * 68, 50 + c[i] * 68];
    else if (view === 'move') [r, g, bl] = [0, 1, 2].map((k) => 90 + w.d2[k][i] * 90);
    else [r, g, bl] = PHASE[w.s[+view][i]];
    d.set([r, g, bl, 255], i * 4);
  }
  if (sel >= 0) d.set([255, 255, 255, 255], sel * 4);
  cx.putImageData(img, 0, 0);
  let plus = 0, minus = 0; const seen = new Set();
  for (let i = 0; i < N * N; i++) {
    for (let k = 0; k < 3; k++) { if (w.d2[k][i] > 0) plus++; else if (w.d2[k][i] < 0) minus++; }
    seen.add(a[i] * 16 + b[i] * 4 + c[i]);
  }
  const pc = (v) => Math.round((100 * v) / (3 * N * N));
  $('status').textContent = `Такт ${w.t} · трити: + ${pc(plus)}%, − ${pc(minus)}%, 0 ${100 - pc(plus) - pc(minus)}% · станів SUBIT-64 на полі: ${seen.size}`;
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
      : PHASE.map((c, q) => sw(c, `${BITS[q]} ${NAMES[+view][q]}`)).join('');
}

function sync() {
  $('moore').value = p.moore ? '1' : '0';
  for (const [id, key] of [['radius', 'r'], ['threshold', 'threshold'], ['back2', 'back'], ['gate', 'gate']]) { $(id).value = p[key]; $(id).nextElementSibling.textContent = p[key]; }
  for (const b of $('dirs').querySelectorAll('button')) b.textContent = `${['WHO', 'WHERE', 'WHEN'][b.dataset.k]} ${p.dir[b.dataset.k] > 0 ? '+' : '−'}`;
}
const reset = () => { w = createWorld(N, Number($('seed').value) || 99); draw(); };
const setPlay = (v) => { playing = v; $('play').textContent = v ? '❚❚ Пауза' : '▶ Пуск'; };
const preset = (name) => { p = structuredClone(PRESETS[name]); sync(); reset(); };

$('play').onclick = () => setPlay(!playing);
$('step').onclick = () => { setPlay(false); tick(w, p); draw(); };
$('reset').onclick = reset;
$('seed').onchange = reset;
$('presets').onclick = (e) => { if (e.target.dataset.p) preset(e.target.dataset.p); };
$('view').onclick = (e) => {
  if (!e.target.dataset.v) return;
  view = e.target.dataset.v;
  for (const b of $('view').children) b.setAttribute('aria-pressed', b === e.target);
  legend(); draw();
};
$('moore').onchange = (e) => { p.moore = e.target.value === '1'; };
for (const [id, key] of [['radius', 'r'], ['threshold', 'threshold'], ['back2', 'back'], ['gate', 'gate']]) $(id).oninput = (e) => { p[key] = +e.target.value; sync(); };
$('dirs').onclick = (e) => { const k = e.target.dataset.k; if (k !== undefined) { p.dir[k] *= -1; sync(); } };
cv.onclick = (e) => {
  const r = cv.getBoundingClientRect(), at = (v, len) => Math.max(0, Math.min(N - 1, Math.floor((v / len) * N)));
  sel = at(e.clientY - r.top, r.height) * N + at(e.clientX - r.left, r.width); draw();
};

preset('spiral'); legend(); setPlay(playing);
requestAnimationFrame(function loop(ts) {
  if (playing && !document.hidden && ts - last > 80) { last = ts; tick(w, p); draw(); }
  requestAnimationFrame(loop);
});
// У вбудованому режимі шапка зайва; при закритті модуля зупиняємося.
if (window.parent !== window) document.querySelector('body > header').hidden = true;
addEventListener('message', (e) => { if (e.origin === location.origin && e.data === 'mod-close') setPlay(false); });
