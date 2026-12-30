import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng } from './lab.mjs';
import { measure, penalty, interesting } from './dyn.mjs';

function run({ arm, seed }) {
  const r = rng(seed), m = rng(seed * 31 + 7);
  const sample = () => { const zero = r(); return Int8Array.from({ length: 64 }, () => (r() < zero ? 0 : r() < 0.5 ? 1 : -1)); };
  const eva = (rule) => measure(rule, seed, { twin: false });
  let best = sample(), bm = eva(best), evals = 1;
  while (evals < 300 && !interesting(bm)) {
    let child;
    if (arm === 'R') child = sample();
    else {
      child = best.slice();
      const used = new Set();
      while (used.size < 3) {
        const row = (m() * 64) | 0;
        if (used.has(row)) continue;
        used.add(row);
        child[row] = ((child[row] + 1 + (m() < 0.5 ? 1 : 2)) % 3) - 1;
      }
    }
    const cm = eva(child);
    evals++;
    if (arm === 'R' || penalty(cm) <= penalty(bm)) { best = child; bm = cm; }
  }
  const found = interesting(bm);
  const out = { arm, seed, evals: found ? evals : 300, found, rule: [...best], train: { period: bm.period, complexity: bm.complexity, activity: bm.activity } };
  if (found) {
    out.damage = measure(best, seed).damage;
    const h = measure(best, seed + 500_000, { n: 128, warm: 2000 });
    out.held = { period: h.period, complexity: h.complexity, activity: h.activity, damage: h.damage };
    out.stable = interesting(h);
  }
  return out;
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(run(job)));
else {
  const jobs = [];
  for (let seed = 6000; seed < 6020; seed++) for (const arm of ['R', 'E']) jobs.push({ arm, seed });
  const out = [], total = jobs.length;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on('message', (x) => { out.push(x); console.log(`${out.length}/${total} ${x.arm} ${x.seed} ${x.found ? 'знайдено за ' + x.evals + (x.stable ? ', стійке' : ', нестійке') : 'не знайдено'}`); next(); });
    next();
  })));
  out.sort((a, b) => a.seed - b.seed || a.arm.localeCompare(b.arm));
  writeFileSync(new URL('./r3_results.json', import.meta.url), JSON.stringify(out));
  const sign = (w, n) => { let p = 0, c = 1; for (let k = 0; k <= n; k++) { if (k >= w) p += c; c = (c * (n - k)) / (k + 1); } return p / 2 ** n; };
  const R = out.filter((x) => x.arm === 'R'), E = out.filter((x) => x.arm === 'E');
  const wins = E.filter((x, i) => x.evals < R[i].evals).length, losses = E.filter((x, i) => x.evals > R[i].evals).length;
  const p = sign(wins, wins + losses), fe = E.filter((x) => x.found), stable = fe.filter((x) => x.stable).length;
  for (const [name, X] of [['R', R], ['E', E]]) console.log(`${name}: знайдено ${X.filter((x) => x.found).length}/20, стійких ${X.filter((x) => x.stable).length}`);
  console.log(`E проти R ${wins}:${losses}, p=${p.toExponential(2)}`);
  console.log('Ворота R3:', p < 0.05 && fe.length >= 10 && stable * 2 >= fe.length ? 'пройдено' : 'не пройдено');
}
