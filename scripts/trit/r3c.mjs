import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng } from './lab.mjs';
import { step, start } from './dyn.mjs';
import { features, refs, n } from './dyn2.mjs';

// пороги з PROTOCOL_R3c
const penalty = (x) => (x.a < 0.005 ? (0.005 - x.a) * 100 + 1 : 0) + Math.max(0, x.a - 0.2) + Math.max(0, x.cl - 0.9) + Math.max(0, 0.75 - x.turn);
const good = (x) => penalty(x) === 0;

const trit = (rule) => [(s, o) => step(s, o, rule, n), (seed) => start(seed, n)];
function run({ arm, seed }) {
  const r = rng(seed), m = rng(seed * 31 + 7);
  const sample = () => { const zero = r(); return Int8Array.from({ length: 64 }, () => (r() < zero ? 0 : r() < 0.5 ? 1 : -1)); };
  const eva = (rule) => features(...trit(rule), seed);
  let best = sample(), bx = eva(best), evals = 1;
  while (evals < 200 && !good(bx)) {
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
    const cx = eva(child);
    evals++;
    if (arm === 'R' || penalty(cx) <= penalty(bx)) { best = child; bx = cx; }
  }
  const found = good(bx), out = { arm, seed, found, evals: found ? evals : 200, rule: [...best], train: bx };
  if (found) { out.held = features(...trit(best), seed + 500_000, 2000); out.stable = good(out.held); }
  return out;
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(run(job)));
else {
  let valid = true;
  const validation = {};
  const list = Object.entries(refs).filter(([k]) => !k.startsWith('spirals'));
  JSON.parse(readFileSync(new URL('./r3_results.json', import.meta.url))).filter((x) => x.stable).slice(0, 10)
    .forEach((x, k) => list.push([`R3#${k} -`, trit(Int8Array.from(x.rule))]));
  for (const [name, [f, init]] of list) {
    const xs = Array.from({ length: 10 }, (_, k) => features(f, init, 41 + k));
    const pass = xs.filter(good).length;
    validation[name] = { pass, xs };
    const ok = name.endsWith('+') ? pass >= 8 : pass <= 2;
    valid &&= ok;
    console.log(`еталон ${name}: ${pass}/10 ${ok ? 'ok' : 'ПОМИЛКА'}`);
  }
  if (!valid) { writeFileSync(new URL('./r3c_results.json', import.meta.url), JSON.stringify({ validation, runs: [] })); console.log('Крок 1 не пройдено, пошук не запускається'); process.exit(0); }
  const jobs = [];
  for (let seed = 7000; seed < 7020; seed++) for (const arm of ['R', 'E']) jobs.push({ arm, seed });
  const out = [], total = jobs.length;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on('message', (x) => { out.push(x); console.log(`${out.length}/${total} ${x.arm} ${x.seed} ${x.found ? 'знайдено за ' + x.evals + (x.stable ? ', стійке' : ', нестійке') : 'не знайдено'}`); writeFileSync(new URL('./r3c_results.json', import.meta.url), JSON.stringify({ validation, runs: out })); next(); });
    next();
  })));
  const sign = (w, k) => { let p = 0, c = 1; for (let i = 0; i <= k; i++) { if (i >= w) p += c; c = (c * (k - i)) / (i + 1); } return p / 2 ** k; };
  out.sort((a, b) => a.seed - b.seed || a.arm.localeCompare(b.arm));
  const by = (arm) => out.filter((x) => x.arm === arm);
  let passed = false;
  for (const arm of ['R', 'E']) {
    const f = by(arm).filter((x) => x.found), st = f.filter((x) => x.stable).length;
    console.log(`${arm}: знайдено ${f.length}/20, стійких ${st}`);
    if (f.length >= 5 && st * 2 >= f.length) passed = true;
  }
  const R = by('R'), E = by('E'), wins = E.filter((x, i) => x.evals < R[i].evals).length, losses = E.filter((x, i) => x.evals > R[i].evals).length;
  console.log(`E проти R ${wins}:${losses}, p=${sign(wins, wins + losses).toExponential(2)}`);
  console.log('Ворота R3c:', passed ? 'пройдено' : 'не пройдено');
}
