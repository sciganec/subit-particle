import './style.css';
import data from './meta-data.json';
import { N, N2, apply, world, step, hits, score } from './meta-core.mjs';

const $ = (id) => document.getElementById(id);
const ARMS = [
  ['P', 'Оператор P на здобутому', (t) => apply(data.P, source(t))],
  ['copy', 'Копія здобутого', (t) => source(t)],
  ['rand', 'З нуля (випадкове)', (t) => Int8Array.from(t.random)],
  ['prand', 'Оператор P на випадковому', (t) => apply(data.P, Int8Array.from(t.random))],
];
const source = (t) => Int8Array.from(t.below[t.below.length - 1]);
const stack = (t, make) => [...t.below.map((r) => Int8Array.from(r)), make(t)];
const task = () => data.tasks.find((t) => String(t.seed) === $('seed').value);
const offset = () => +$('offset').value;

for (const t of data.tasks) $('seed').add(new Option(t.seed, t.seed));
const panels = ARMS.map(([id, name, make]) => {
  const fig = document.createElement('figure');
  fig.innerHTML = `<figcaption>${name}<br><b></b></figcaption><canvas width="${N}" height="${N}" role="img" aria-label="${name}"></canvas>`;
  $('panels').append(fig);
  const cv = fig.querySelector('canvas'), cx = cv.getContext('2d');
  return { id, make, cx, img: cx.createImageData(N, N), label: fig.querySelector('b'), world: null, score: 0 };
});

let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, last = 0;
function draw() {
  for (const p of panels) {
    const h = hits(p.world, offset());
    let good = 0;
    for (let i = 0; i < N2; i++) { good += h[i]; p.img.data.set(h[i] ? [92, 200, 140, 255] : [28, 36, 52, 255], i * 4); }
    p.cx.putImageData(p.img, 0, 0);
    p.label.textContent = `зараз ${Math.round((100 * good) / N2)}% · оцінка ${Math.round(100 * p.score)}% ${p.score >= data.target ? '✓' : '✗'}`;
  }
  $('tick').textContent = `Такт ${panels[0].world.t} з 64. «Оцінка» рахується за протоколом: такти 25–32, чотири початкові стани.`;
}
function reset() {
  const t = task();
  for (const p of panels) {
    const rules = stack(t, p.make);
    p.world = world(rules, t.s * 10);
    p.score = score(rules, t.s, offset());
  }
  draw();
}
const setPlay = (v) => { playing = v; $('play').textContent = v ? '❚❚ Пауза' : '▶ Пуск'; };
$('play').onclick = () => { if (!playing && panels[0].world.t >= 64) reset(); setPlay(!playing); };
$('reset').onclick = () => { reset(); setPlay(true); };
$('seed').onchange = () => { reset(); setPlay(true); };
$('offset').onchange = () => { reset(); setPlay(true); $('summary').textContent = 'Ще не пораховано.'; };
$('all').onclick = async () => {
  const c = offset(), passed = ARMS.map(() => 0);
  $('all').disabled = $('offset').disabled = true;
  for (let k = 0; k < data.tasks.length; k++) {
    const t = data.tasks[k];
    ARMS.forEach(([, , make], a) => { if (score(stack(t, make), t.s, c) >= data.target) passed[a]++; });
    $('summary').textContent = `Зсув c = ${c}, пораховано ${k + 1} із ${data.tasks.length}\n` + ARMS.map(([, name], a) => `${name}: ${passed[a]}`).join('\n');
    await new Promise((r) => setTimeout(r));
  }
  $('all').disabled = $('offset').disabled = false;
};

// типова задача 9001 або перша, де оператор проходить поріг
$('seed').value = String((data.tasks.find((t) => score(stack(t, ARMS[0][2]), t.s, 3) >= data.target) || data.tasks[0]).seed);
reset(); setPlay(playing);
requestAnimationFrame(function loop(ts) {
  if (playing && !document.hidden && ts - last > 150) {
    last = ts;
    for (const p of panels) step(p.world);
    draw();
    if (panels[0].world.t >= 64) setPlay(false);
  }
  requestAnimationFrame(loop);
});
