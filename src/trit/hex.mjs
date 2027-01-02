// Соти: клітинний автомат на шестикутнику радіуса R (осьові координати q, r). Окреме ядро з шістьма сусідами,
// тому симетрії сніжинки (6 обертів і дзеркала) зберігаються точно. Чисті функції, перевіряє scripts/trit/test.mjs.
import { rng } from './core.mjs';

export const STEPS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
// kind: 'snow' — клітина назавжди замерзає, якщо замерзлих сусідів рівно стільки, скільки в born;
// 'cycle' — клітина переходить у наступну з L фаз, якщо там уже thr сусідів.
export const HEX_RULES = {
  snow: { name: 'Сніжинка', kind: 'snow', born: [1] },
  fluffy: { name: 'Пухнаста сніжинка', kind: 'snow', born: [1, 3] },
  spirals: { name: 'Спіралі', kind: 'cycle', L: 4, thr: 1, block: 10 },
  tangle: { name: 'Густі спіралі', kind: 'cycle', L: 4, thr: 1, block: 6 },
  lace: { name: 'Мереживо', kind: 'cycle', L: 3, thr: 2, block: 4 },
};

export function board(R) {
  const side = 2 * R + 1, cells = [], index = new Int32Array(side * side).fill(-1);
  for (let r = -R; r <= R; r++) for (let q = -R; q <= R; q++) if (Math.abs(q + r) <= R) { index[(r + R) * side + q + R] = cells.length; cells.push([q, r]); }
  const at = (q, r) => (Math.abs(q) > R || Math.abs(r) > R ? -1 : index[(r + R) * side + q + R]);
  const near = new Int32Array(cells.length * 6);
  cells.forEach(([q, r], i) => STEPS.forEach(([dq, dr], k) => { near[i * 6 + k] = at(q + dq, r + dr); }));
  return { R, cells, at, near };
}

// Орбіта клітини: 6 обертів на 60° і, якщо sym = 12, ще їхні дзеркала.
export function orbit(q, r, sym) {
  const out = [];
  for (const [a, b] of sym === 12 ? [[q, r], [r, q]] : [[q, r]]) {
    let [x, y] = [a, b];
    for (let k = 0; k < 6; k++) { out.push([x, y]); [x, y] = [-y, x + y]; }
  }
  return out;
}

// Початок: для сніжинки одна клітина в центрі, інакше симетричні випадкові фази.
export function createHex(R, rule, seed, sym = 12) {
  const b = board(R), s = new Uint8Array(b.cells.length), age = new Uint16Array(b.cells.length), random = rng(seed);
  if (rule.kind === 'snow') {
    s[b.at(0, 0)] = 1;
    // інші сніжинки: кілька симетричних зерен біля центру
    if (seed > 1) for (let k = 0; k < 2; k++) {
      const q = 1 + Math.floor(random() * 5), r = Math.floor(random() * 3);
      for (const [x, y] of orbit(q, r, sym)) s[b.at(x, y)] = 1;
    }
  } else {
    // клітини однієї орбіти мають спільного представника, тож початок симетричний; block — розмір плями
    const values = Array.from({ length: 4096 }, () => Math.floor(random() * rule.L));
    b.cells.forEach(([q, r], i) => {
      const [u, v] = orbit(q, r, sym).reduce((a, c) => (c[0] > a[0] || (c[0] === a[0] && c[1] > a[1]) ? c : a));
      s[i] = values[(Math.round(u / rule.block) * 64 + Math.round(v / rule.block) + 2048) & 4095];
    });
  }
  return { ...b, s, age, t: 0 };
}

// Один такт; повертає кількість змінених клітин.
export function tickHex(w, rule) {
  const next = w.s.slice();
  let changed = 0;
  w.t++;
  for (let i = 0; i < w.s.length; i++) {
    const want = rule.kind === 'snow' ? 1 : (w.s[i] + 1) % rule.L;
    if (rule.kind === 'snow' && w.s[i]) continue;
    let count = 0;
    for (let k = 0; k < 6; k++) { const j = w.near[i * 6 + k]; if (j >= 0 && w.s[j] === want) count++; }
    if (rule.kind === 'snow' ? rule.born.includes(count) : count >= rule.thr) { next[i] = want; w.age[i] = w.t; changed++; }
  }
  w.s = next;
  return changed;
}

// Яку клітину видно в кожному пікселі квадрата size × size (−1 — поза шестикутником).
export function pixelMap(w, size) {
  const width = size / (2 * w.R + 1), s = width / Math.sqrt(3), map = new Int32Array(size * size);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = px + 0.5 - size / 2, y = py + 0.5 - size / 2;
    let q = (x * Math.sqrt(3) / 3 - y / 3) / s, r = (2 * y) / 3 / s, u = -q - r;
    // округлення в кубічних координатах
    let a = Math.round(q), b = Math.round(r), c = Math.round(u);
    const da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - u);
    if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c;
    map[py * size + px] = w.at(a, b) >= 0 && Math.abs(a + b) <= w.R ? w.at(a, b) : -1;
  }
  return map;
}
