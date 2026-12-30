// Дослід SUBIT-TRIT: правило осі = таблиця з 64 тритів.
// Індекс рядка: d*16 + A*4 + B, де d = (фаза попередньої осі − своя) mod 4,
// A, B = групи кількості сусідів (Мур, r=1) на крок попереду / позаду: 0, 1, 2–3, 4+.
import { rng } from '../../src/trit/core.mjs';
export { rng };
export const N = 32, TICKS = 32, TAIL = 8;
const BUCKET = [0, 1, 2, 2, 3, 3, 3, 3, 3];
const tables = new Map();
function neighbourTable(n) {
  if (!tables.has(n)) {
    const nb = new Int32Array(n * n * 8);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let j = (y * n + x) * 8;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) nb[j++] = ((y + dy + n) % n) * n + ((x + dx + n) % n);
    }
    tables.set(n, nb);
  }
  return tables.get(n);
}
export function initial(seed, n = N) {
  const r = rng(seed);
  return [0, 1, 2].map(() => Uint8Array.from({ length: n * n }, () => (r() * 4) | 0));
}
// rules: таблиці осей 0..k (k = номер задачі). Оцінка: частка клітин у цілі, середня за TAIL тактів.
// k=0: частка сусідніх пар (вісім сусідів) з однаковою фазою WHO; k=1: WHERE − WHO = 1; k=2: WHEN − WHERE = 1.
// opts: ticks (тривалість), noise (частка переходів, замінених випадковим тритом).
export function evaluate(rules, inits, visits, { ticks = TICKS, noise = 0 } = {}) {
  const n = Math.round(Math.sqrt(inits[0][0].length)), N2 = n * n, NB = neighbourTable(n), random = rng(12345);
  const k = rules.length - 1;
  let total = 0;
  for (const init of inits) {
    let cur = [0, 1, 2].map((a) => init[a].slice()), nxt = [0, 1, 2].map(() => new Uint8Array(N2));
    for (let t = 0; t < ticks; t++) {
      for (let a = 0; a <= k; a++) {
        const s = cur[a], prev = cur[(a + 2) % 3], rule = rules[a], out = nxt[a];
        for (let i = 0; i < N2; i++) {
          const q = s[i], up = (q + 1) & 3, down = (q + 3) & 3;
          let f = 0, b = 0;
          for (let j = i * 8, end = j + 8; j < end; j++) { const v = s[NB[j]]; if (v === up) f++; else if (v === down) b++; }
          const row = ((prev[i] - q) & 3) * 16 + BUCKET[f] * 4 + BUCKET[b];
          if (visits && a === k) visits[row]++;
          out[i] = (q + (noise && random() < noise ? ((random() * 3) | 0) - 1 : rule[row]) + 4) & 3;
        }
      }
      for (let a = 0; a <= k; a++) { const x = cur[a]; cur[a] = nxt[a]; nxt[a] = x; }
      if (t >= ticks - TAIL) {
        if (k === 0) {
          const s = cur[0];
          let same = 0;
          for (let i = 0; i < N2; i++) for (let j = i * 8, end = j + 8; j < end; j++) if (s[NB[j]] === s[i]) same++;
          total += same / (8 * N2);
        } else {
          let hit = 0;
          for (let i = 0; i < N2; i++) if (((cur[k][i] - cur[k - 1][i]) & 3) === 1) hit++;
          total += hit / N2;
        }
      }
    }
  }
  return total / (TAIL * inits.length);
}
// (1+1)-пошук. weights(visits) повертає ваги рядків; мутація завжди змінює рівно m різних рядків.
export function search({ prefix, seed, budget, target, m = 3, weights }) {
  const r = rng(seed), inits = [initial(seed * 7 + 1), initial(seed * 7 + 2)];
  const trit = () => ((r() * 3) | 0) - 1;
  let best = Int8Array.from({ length: 64 }, trit);
  let visits = new Float64Array(64), score = evaluate([...prefix, best], inits, visits), evals = 1;
  while (evals < budget && score < target) {
    const w = weights ? weights(visits) : null, child = best.slice(), used = new Set();
    while (used.size < m) {
      let row = (r() * 64) | 0;
      if (w) { let x = r() * w.reduce((s, v) => s + v, 0); row = 0; while ((x -= w[row]) > 0) row++; }
      if (used.has(row)) continue;
      used.add(row);
      child[row] = ((child[row] + 1 + (r() < 0.5 ? 1 : 2)) % 3) - 1;
    }
    const v = new Float64Array(64), s = evaluate([...prefix, child], inits, v);
    evals++;
    if (s >= score) { best = child; score = s; visits = v; }
  }
  return { evals, score, best, solved: score >= target };
}
