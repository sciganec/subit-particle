// Пошук довгограючих конфігурацій (дослідницький, без зафіксованого протоколу й без воріт).
// Просіювання на такті 400, далі 2000 і 10000; міри з dyn2.mjs.
import { readFileSync, appendFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng } from './lab.mjs';
import { step, start } from './dyn.mjs';
import { features } from './dyn2.mjs';
import { createWorld, tick } from '../../src/trit/core.mjs';

const OUT = process.argv[2] || '/tmp/long.jsonl', MINUTES = +(process.argv[3] || 20), n = 128;
const alive = (x) => x.a >= 0.005 && x.a <= 0.35 && x.cl <= 0.9 && x.turn >= 0.7;
function tableSystem(table) { return [(s, o) => step(s, o, table, n), (seed) => start(seed, n)]; }
function ruleSystem(p) {
  const w = createWorld(n, 1), N = n * n;
  const f = (s, o) => { for (let k = 0; k < 3; k++) w.s[k].set(s.subarray(k * N, (k + 1) * N)); tick(w, p); for (let k = 0; k < 3; k++) o.set(w.s[k], k * N); };
  return [f, (seed) => start(seed, n)];
}
function candidate(r, seeds) {
  const int = (lo, hi) => lo + ((r() * (hi - lo + 1)) | 0);
  if (r() < 0.6) {
    let t;
    if (r() < 0.7 && seeds.length) { t = seeds[int(0, seeds.length - 1)].slice(); for (let k = int(1, 4); k > 0; k--) t[int(0, 63)] = int(-1, 1); }
    else { const z = r(); t = Array.from({ length: 64 }, () => (r() < z ? 0 : r() < 0.5 ? 1 : -1)); }
    return { table: t };
  }
  const R = int(1, 3), moore = r() < 0.5, size = moore ? (2 * R + 1) ** 2 - 1 : 2 * R * (R + 1), top = Math.max(2, Math.min(15, Math.round(size / 3)));
  const thr = int(1, top), back = r() < 0.5 ? int(1, Math.min(15, top + 4)) : 0;
  return { rule: { r: R, moore, threshold: r() < 0.3 ? [int(1, top), int(1, top), int(1, top)] : [thr, thr, thr], back: [back, back, back], gate: r() < 0.3 ? int(1, 3) : 0, dir: [1, r() < 0.2 ? -1 : 1, 1] } };
}
if (!isMainThread) {
  const r = rng(workerData.id + 41), end = Date.now() + MINUTES * 60000, seeds = workerData.seeds;
  while (Date.now() < end) {
    const c = candidate(r, seeds), sys = c.table ? tableSystem(Int8Array.from(c.table)) : ruleSystem(c.rule);
    const a = features(...sys, 99, 400);
    if (!alive(a)) continue;
    const b = features(...sys, 99, 2000);
    if (!alive(b)) continue;
    const d = features(...sys, 99, 10000);
    if (!alive(d)) continue;
    if (c.table) seeds.push(c.table);
    parentPort.postMessage({ ...c, at400: a, at2000: b, at10000: d });
  }
} else {
  const seeds = JSON.parse(readFileSync(new URL('./r3c_results.json', import.meta.url))).runs.filter((x) => x.stable).map((x) => x.rule);
  for (let id = 0; id < availableParallelism(); id++) new Worker(new URL(import.meta.url), { workerData: { id, seeds }, argv: [OUT, String(MINUTES)] })
    .on('message', (m) => { appendFileSync(OUT, JSON.stringify(m) + '\n'); console.log(m.table ? 'таблиця' : JSON.stringify(m.rule), 'a', m.at10000.a.toFixed(3), 'cl', m.at10000.cl.toFixed(2), 'turn', m.at10000.turn.toFixed(2)); });
}
