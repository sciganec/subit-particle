// R4: сходинки з довільною кількістю шарів. Шар k читає шар k−1; правило — 64 трити, як у lab.mjs.
import { readFileSync } from 'node:fs';
import { rng, initial } from './lab.mjs';
const N = 32, N2 = N * N, BUCKET = [0, 1, 2, 2, 3, 3, 3, 3, 3];
const NB = new Int32Array(N2 * 8);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let j = (y * N + x) * 8;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) NB[j++] = ((y + dy + N) % N) * N + ((x + dx + N) % N);
}
export const WHO = Int8Array.from(JSON.parse(readFileSync(new URL('./prefix.json', import.meta.url)))[0]);
export const layers = (seed, depth) => Array.from({ length: depth }, (_, k) => initial(seed * 16 + k, N)[0]);
// rules[0..depth−1]; оцінка — частка клітин, де (верхній шар − попередній) mod 4 = offset, за останні 8 з 32 тактів.
// Перший шар читає нерухоме поле (як WHO в R1).
export function evaluate(rules, inits, offset) {
  const depth = rules.length;
  let total = 0;
  for (const init of inits) {
    let cur = init.slice(0, depth).map((a) => a.slice()), nxt = cur.map(() => new Uint8Array(N2));
    const env = init[depth];
    for (let t = 0; t < 32; t++) {
      for (let a = 0; a < depth; a++) {
        const s = cur[a], prev = a ? cur[a - 1] : env, rule = rules[a], out = nxt[a];
        for (let i = 0; i < N2; i++) {
          const q = s[i], up = (q + 1) & 3, down = (q + 3) & 3;
          let f = 0, b = 0;
          for (let j = i * 8, end = j + 8; j < end; j++) { const v = s[NB[j]]; if (v === up) f++; else if (v === down) b++; }
          out[i] = (q + rule[((prev[i] - q) & 3) * 16 + BUCKET[f] * 4 + BUCKET[b]] + 4) & 3;
        }
      }
      const x = cur; cur = nxt; nxt = x;
      if (t >= 24) {
        const top = cur[depth - 1], below = cur[depth - 2];
        let hit = 0;
        for (let i = 0; i < N2; i++) if (((top[i] - below[i]) & 3) === offset) hit++;
        total += hit / N2;
      }
    }
  }
  return total / (8 * inits.length);
}
// (1+1) з 4 незмінними станами; мутація 3 рядків.
export function search({ below, seed, offset, init, budget, target }) {
  const r = rng(seed), depth = below.length + 1;
  const inits = [0, 1, 2, 3].map((k) => layers(seed * 10 + k, depth + 1));
  let best = init.slice(), score = evaluate([...below, best], inits, offset), evals = 1;
  while (evals < budget && score < target) {
    const child = best.slice(), used = new Set();
    while (used.size < 3) {
      const row = (r() * 64) | 0;
      if (used.has(row)) continue;
      used.add(row);
      child[row] = ((child[row] + 1 + (r() < 0.5 ? 1 : 2)) % 3) - 1;
    }
    const s = evaluate([...below, child], inits, offset);
    evals++;
    if (s >= score) { best = child; score = s; }
  }
  return { evals, score, best, solved: score >= target };
}
export function randomRule(seed) { const r = rng(seed); return Int8Array.from({ length: 64 }, () => ((r() * 3) | 0) - 1); }
export function shuffled(rule, seed) { const r = rng(seed), x = rule.slice(); for (let i = 63; i > 0; i--) { const j = (r() * (i + 1)) | 0; [x[i], x[j]] = [x[j], x[i]]; } return x; }
