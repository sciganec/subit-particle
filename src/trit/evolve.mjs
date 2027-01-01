// Пошук красивих конфігурацій: випадкові та мутовані геноми, відсів нудного. Краси фільтр не оцінює:
// він лише прибирає завмерлі, однорідні та шумові поля; обирає людина.
import { createCycle, createWorld, cycleIndex, tick } from './core.mjs';

export const SIZE = 64, TICKS = 200;
const pick = (r, list) => list[(r() * list.length) | 0];
const int = (r, lo, hi) => lo + ((r() * (hi - lo + 1)) | 0);
const INITS = ['random', 'blocks', 'vortex', 'duo', 'mirror', 'kaleido', 'grid', 'galaxy'];
const PALS = { threshold: ['calm', 'lagoon', 'ember', 'twilight'], cycle: ['calm', 'lagoon', 'ember', 'twilight'], gen: ['night', 'calm'] };
const around = (g) => (g.moore ? (2 * g.r + 1) ** 2 - 1 : 2 * g.r * (g.r + 1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function fit(g) {
  const most = Math.min(15, around(g));
  g.thr = clamp(g.thr, 1, Math.max(2, Math.ceil(most / (g.kind === 'cycle' ? 4 : 2))));
  g.back = g.kind === 'threshold' && g.back ? clamp(g.back, 1, most) : 0;
  return g;
}
export function randomGenome(r) {
  const kind = pick(r, ['threshold', 'threshold', 'cycle', 'cycle', 'gen']);
  const g = { kind, r: int(r, 1, kind === 'gen' ? 1 : 3), moore: r() < 0.6, thr: 0, back: 0, L: pick(r, [8, 16]), b: '', s: '', init: pick(r, INITS), seed: int(r, 1, 99999), palette: pick(r, PALS[kind]) };
  g.thr = int(r, 1, Math.max(2, Math.round(around(g) / (kind === 'cycle' ? 7 : 4))));
  if (kind === 'threshold' && r() < 0.25) g.back = g.thr + int(r, 0, 3);
  if (kind === 'gen') {
    const digits = (chance) => [1, 2, 3, 4, 5, 6, 7, 8].filter(() => r() < chance).join('');
    g.b = digits(0.25) || '2'; g.s = r() < 0.5 ? '' : digits(0.4);
  }
  return fit(g);
}
// Мутація міняє одну-дві речі; рід правила лишається.
export function mutate(parent, r) {
  const g = { ...parent };
  const flip = (text) => { const d = String(int(r, 1, 8)); return (text.includes(d) ? text.replace(d, '') : [...text, d].sort().join('')); };
  const moves = [
    () => { g.seed = int(r, 1, 99999); }, () => { g.init = pick(r, INITS); }, () => { g.palette = pick(r, PALS[g.kind]); },
    ...(g.kind === 'gen' ? [() => { g.b = flip(g.b) || '2'; }, () => { g.s = flip(g.s); }, () => { g.moore = !g.moore; }]
      : [() => { g.thr += r() < 0.5 ? 1 : -1; }, () => { g.moore = !g.moore; }, () => { g.r = clamp(g.r + (r() < 0.5 ? 1 : -1), 1, 3); },
        g.kind === 'cycle' ? () => { g.L = g.L === 8 ? 16 : 8; } : () => { g.back = g.back ? (r() < 0.5 ? 0 : g.back + (r() < 0.5 ? 1 : -1)) : g.thr + int(r, 0, 2); }]),
  ];
  for (let k = r() < 0.5 ? 1 : 2; k > 0; k--) pick(r, moves)();
  return fit(g);
}
// Зміни правила відносно BASE модуля.
export const ruleOf = (g) => ({
  r: g.r, moore: g.moore,
  ...(g.kind === 'gen' ? { gen: { b: g.b, s: g.s } } : { threshold: [g.thr, g.thr, g.thr], back: [g.back, g.back, g.back], ...(g.kind === 'cycle' ? { cycle: g.L } : {}) }),
});

// Міри на останніх тактах: moved (частка клітин, що змінилися), top (частка найчастішої фази),
// smooth (частка сусідів із тією самою фазою, для довгого циклу із сусідньою).
export function evaluate(g, size = SIZE, ticks = TICKS) {
  const p = { back: [0, 0, 0], gate: 0, dir: [1, 1, 1], noise: 0, wall: false, ...ruleOf(g) };
  p.threshold ||= [3, 3, 3];
  const w = g.kind === 'cycle' ? createCycle(size, g.seed, g.init, g.L) : createWorld(size, g.seed, g.init);
  const L = g.kind === 'cycle' ? g.L : 4, n = size * size;
  const phases = () => Uint8Array.from(w.s[0], (v, i) => (g.kind === 'cycle' ? cycleIndex(v, w.s[1][i]) % L : v));
  let moved = 0, before;
  for (let t = 0; t < ticks; t++) {
    if (t === ticks - 20) before = phases();
    tick(w, p);
    if (t >= ticks - 20) { let m = 0; for (let i = 0; i < n; i++) if (w.d2[0][i] || w.d2[1][i]) m++; moved += m / n / 20; }
  }
  const f = phases(), count = new Array(L).fill(0);
  let smooth = 0, shifted = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, v = f[i];
    count[v]++;
    if (v !== before[i]) shifted++;
    for (const j of [y * size + ((x + 1) % size), ((y + 1) % size) * size + x]) {
      const d = Math.min((f[j] - v + L) % L, (v - f[j] + L) % L);
      if (d <= (g.kind === 'cycle' ? 1 : 0)) smooth += 0.5;
    }
  }
  const m = { moved, top: Math.max(...count) / n, smooth: smooth / n, shifted: shifted / n };
  m.why = moved < 0.03 ? 'завмерло' : m.top > (g.kind === 'gen' ? 0.95 : 0.7) ? 'однорідне' : m.smooth < 0.6 ? 'шум' : m.shifted < 0.02 ? 'повтор' : '';
  return { ...m, frame: f };
}
export const keyOf = (g) => JSON.stringify(g);
