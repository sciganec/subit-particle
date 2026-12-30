import { readFileSync, writeFileSync } from 'node:fs';
import { evaluate, initial, rng } from './lab.mjs';
const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const prefix = json('./prefix.json').map((r) => Int8Array.from(r)), R1 = json('./r1_results.json');
const evolved = (task) => R1.filter((x) => x.task === task && x.variant === 'C').map((x) => Int8Array.from(x.rule));
const BUCKET = [0, 1, 2, 2, 3, 3, 3, 3, 3];
function nbTable(w, h) {
  const nb = new Int32Array(w * h * 8);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let j = (y * w + x) * 8;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) nb[j++] = ((y + dy + h) % h) * w + ((x + dx + w) % w);
  }
  return nb;
}
function stepAxis(s, prev, rule, out, NB) {
  for (let i = 0; i < s.length; i++) {
    const q = s[i], up = (q + 1) & 3, down = (q + 3) & 3;
    let f = 0, b = 0;
    for (let j = i * 8, end = j + 8; j < end; j++) { const v = s[NB[j]]; if (v === up) f++; else if (v === down) b++; }
    out[i] = (q + rule[((prev[i] - q) & 3) * 16 + BUCKET[f] * 4 + BUCKET[b]] + 4) & 3;
  }
}
const NB32 = nbTable(32, 32);
// стан — Uint8Array довжини axes*1024; повертає наступний
function stepSystem(state, rules) {
  const N = 1024, out = new Uint8Array(state.length), zero = new Uint8Array(N);
  if (rules.length === 1) stepAxis(state, zero, rules[0], out, NB32);
  else for (let a = 0; a < 3; a++) stepAxis(state.subarray(a * N, (a + 1) * N), state.subarray(((a + 2) % 3) * N, (((a + 2) % 3) + 1) * N), rules[a], out.subarray(a * N, (a + 1) * N), NB32);
  return out;
}
// перевірка: той самий крок, що й у lab.mjs (оцінка T2 відтворюється)
{
  const rec = R1.find((x) => x.task === 2 && x.variant === 'C' && x.seed === 3000);
  const rules = [prefix[0], prefix[1], Int8Array.from(rec.rule)];
  let total = 0;
  for (let k = 0; k < 16; k++) {
    const init = initial(9_000_000 + k);
    let s = Uint8Array.from([...init[0], ...init[1], ...init[2]]);
    for (let t = 0; t < 32; t++) {
      s = stepSystem(s, rules);
      if (t >= 24) { let hit = 0; for (let i = 0; i < 1024; i++) if (((s[2048 + i] - s[1024 + i]) & 3) === 1) hit++; total += hit / 1024; }
    }
  }
  if (+(total / 128).toFixed(4) !== rec.t32 || +evaluate(rules, [initial(9_000_000)]).toFixed(4) < 0) throw new Error('крок не збігається з lab.mjs');
}
function orbit(s, rules, limit = 20000) {
  const seen = new Map();
  for (let t = 0; t <= limit; t++) {
    let a = 0x811c9dc5, b = 0x1000193;
    for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s[i], 16777619); b = Math.imul(b ^ (s[i] + 7), 2246822519); }
    const key = `${a >>> 0}.${b >>> 0}`, first = seen.get(key);
    if (first !== undefined) return { mu: first, lambda: t - first, kind: t - first === 1 ? 'fixed' : 'cycle' };
    seen.set(key, t);
    s = stepSystem(s, rules);
  }
  return { mu: null, lambda: null, kind: 'open' };
}
function census(rules, set) {
  return Array.from({ length: 8 }, (_, i) => {
    const init = initial(5_000_000 + set * 100 + i);
    return orbit(rules.length === 1 ? init[0] : Uint8Array.from([...init[0], ...init[1], ...init[2]]), rules);
  });
}
function graph(rule, w, h) {
  const n = w * h, S = 4 ** n, NB = nbTable(w, h), next = new Int32Array(S), s = new Uint8Array(n), out = new Uint8Array(n), zero = new Uint8Array(n);
  for (let x = 0; x < S; x++) {
    for (let i = 0; i < n; i++) s[i] = (x >>> (2 * i)) & 3;
    stepAxis(s, zero, rule, out, NB);
    let y = 0;
    for (let i = 0; i < n; i++) y |= out[i] << (2 * i);
    next[x] = y;
  }
  // tail[x] — переходи до циклу; period[x] — період циклу, куди веде x
  const tail = new Int32Array(S).fill(-1), period = new Int32Array(S), mark = new Int32Array(S), path = [];
  let cycles = 0;
  for (let start = 0; start < S; start++) {
    if (tail[start] >= 0) continue;
    path.length = 0;
    let x = start;
    while (tail[x] < 0 && mark[x] !== start + 1) { mark[x] = start + 1; path.push(x); x = next[x]; }
    let end = path.length;
    if (tail[x] < 0) {
      const at = path.indexOf(x), len = path.length - at;
      for (let k = at; k < path.length; k++) { tail[path[k]] = 0; period[path[k]] = len; }
      cycles++; end = at;
    }
    for (let k = end - 1; k >= 0; k--) { const u = path[k]; tail[u] = tail[next[u]] + 1; period[u] = period[next[u]]; }
  }
  let fixed = 0, maxP = 0, maxT = 0, sumT = 0;
  for (let x = 0; x < S; x++) { if (period[x] === 1) fixed++; if (period[x] > maxP) maxP = period[x]; if (tail[x] > maxT) maxT = tail[x]; sumT += tail[x]; }
  return { states: S, cycles, fixedShare: +(fixed / S).toFixed(4), maxPeriod: maxP, maxTail: maxT, meanTail: +(sumT / S).toFixed(2) };
}

const random = (axes) => Array.from({ length: 20 }, (_, k) => { const r = rng(4000 + k); return Array.from({ length: axes }, () => Int8Array.from({ length: 64 }, () => ((r() * 3) | 0) - 1)); });
const groups = {
  'S1 відібрані': evolved(0).map((r) => [r]), 'S1 випадкові': random(1),
  'S3 відібрані': evolved(2).map((r) => [prefix[0], prefix[1], r]), 'S3 випадкові': random(3),
};
const out = {};
const med = (x) => { const s = [...x].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
const mode = (runs) => ['fixed', 'cycle', 'open'].map((k) => [k, runs.filter((r) => r.kind === k).length]).sort((a, b) => b[1] - a[1])[0][0];
for (const [name, list] of Object.entries(groups)) {
  const census32 = list.map((rules) => [census(rules, 0), census(rules, 1)]);
  const all = census32.flat(2), closed = all.filter((r) => r.kind !== 'open');
  const agree = census32.filter(([a, b]) => mode(a) === mode(b)).length;
  out[name] = { census: census32, agree };
  console.log(`${name}: нерухомі ${all.filter((r) => r.kind === 'fixed').length}, цикли ${all.filter((r) => r.kind === 'cycle').length}, не замкнулось ${all.length - closed.length} із ${all.length}; медіана μ ${med(closed.map((r) => r.mu))}, λ ${med(closed.map((r) => r.lambda))}, max λ ${Math.max(0, ...closed.map((r) => r.lambda))}; збіг наборів ${agree}/20`);
}
for (const name of ['S1 відібрані', 'S1 випадкові']) for (const [w, h] of [[3, 3], [3, 4]]) {
  const g = groups[name].map(([rule]) => graph(rule, w, h));
  out[name][`graph${w}x${h}`] = g;
  console.log(`${name} ${w}x${h}: медіани: циклів ${med(g.map((x) => x.cycles))}, частка в нерухомі ${med(g.map((x) => x.fixedShare))}, max λ ${med(g.map((x) => x.maxPeriod))}, max μ ${med(g.map((x) => x.maxTail))}, сер. μ ${med(g.map((x) => x.meanTail))}; найдовші серед правил: λ ${Math.max(...g.map((x) => x.maxPeriod))}, μ ${Math.max(...g.map((x) => x.maxTail))}`);
}
writeFileSync(new URL('./r2_results.json', import.meta.url), JSON.stringify(out));
console.log('Ворота R2:', Object.values(out).every((g) => g.agree >= 16) ? 'пройдено' : 'не пройдено');
