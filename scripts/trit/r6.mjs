import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng } from './lab.mjs';
import { search, evaluate, layers, randomRule, WHO } from './ladder.mjs';
import { apply } from '../../src/trit/meta-core.mjs';

const TARGET = 0.72;
function chain(seed) {
  const below = [WHO], tasks = [];
  for (let depth = 2; depth <= 4; depth++) {
    const s = seed + depth * 1000;
    if (depth >= 3) tasks.push({ s, depth, below: below.slice(), source: below[below.length - 1] });
    below.push(search({ below: below.slice(), seed: s, offset: 1, init: randomRule(s), budget: 600, target: TARGET }).best);
  }
  return tasks;
}
const value = (t, rule, delta) => evaluate([...t.below, rule], [0, 1, 2, 3].map((k) => layers(t.s * 10 + k, t.depth + 1)), (1 + delta) % 4);
const times = (op, rule, k) => { for (let i = 0; i < k; i++) rule = apply(op, rule); return rule; };
const identity = () => ({ pi: [0, 1, 2, 3], sigma: [0, 1, 2, 3], tau: [0, 1, 2, 3], omega: [-1, 0, 1] });
const shift = { ...identity(), pi: [1, 2, 3, 0] };
function randomOp(seed) {
  const r = rng(seed), four = () => [0, 1, 2, 3].map(() => (r() * 4) | 0);
  return { pi: four(), sigma: four(), tau: four(), omega: [0, 1, 2].map(() => ((r() * 3) | 0) - 1) };
}
function run(run, { train, test }) {
  const fitness = (op) => train.reduce((s, t) => s + Math.min(TARGET, value(t, apply(op, t.source), 1)), 0) / train.length;
  const r = rng(600 + run);
  let P = identity(), score = fitness(P);
  for (let step = 0; step < 400; step++) {
    const child = structuredClone(P), part = ['pi', 'sigma', 'tau', 'omega'][(r() * 4) | 0];
    child[part][(r() * child[part].length) | 0] = part === 'omega' ? ((r() * 3) | 0) - 1 : (r() * 4) | 0;
    const s = fitness(child);
    if (s >= score) { P = child; score = s; }
  }
  const count = (op, k, delta) => test.filter((t) => value(t, times(op, t.source, k), delta) >= TARGET).length;
  const Rn = randomOp(700 + run), out = { run, P, score };
  for (const d of [1, 2, 3]) {
    out[`self${d}`] = count(P, d, d);
    out[`plain${d}`] = count(P, 1, d);
    out[`copy${d}`] = count(P, 0, d);
    out[`random${d}`] = count(Rn, d, d);
    out[`ceil${d}`] = count(shift, d, d);
  }
  return out;
}
if (!isMainThread) parentPort.on('message', (i) => parentPort.postMessage(run(i, workerData)));
else {
  const data = { train: [], test: [] };
  for (let seed = 8100; seed < 8110; seed++) data.train.push(...chain(seed));
  for (let seed = 9100; seed < 9120; seed++) data.test.push(chain(seed)[1]);
  console.log('ланцюги готові');
  const jobs = Array.from({ length: 10 }, (_, i) => i), out = [];
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((end) => {
    const w = new Worker(new URL(import.meta.url), { workerData: data });
    const next = () => { const j = jobs.shift(); if (j !== undefined) w.postMessage(j); else { w.terminate(); end(); } };
    w.on('message', (x) => {
      out.push(x);
      console.log(`еволюція ${x.run}: π=${x.P.pi} σ=${x.P.sigma} τ=${x.P.tau} ω=${x.P.omega} придатність ${x.score.toFixed(3)} | P ${x.self1}/${x.ceil1}, P² ${x.self2}/${x.ceil2}, P³ ${x.self3}/${x.ceil3}`);
      writeFileSync(new URL('./r6_results.json', import.meta.url), JSON.stringify(out.slice().sort((a, b) => a.run - b.run)));
      next();
    });
    next();
  })));
  const sum = (k) => out.reduce((s, x) => s + x[k], 0);
  for (const d of [1, 2, 3]) console.log(`Δ=${d}, усього з 200: самозастосування ${sum('self' + d)}, P без повторення ${sum('plain' + d)}, копія ${sum('copy' + d)}, випадковий ${sum('random' + d)}, стеля ${sum('ceil' + d)}`);
  const ok = out.filter((x) => x.self2 * 2 >= x.ceil2 && x.self3 * 2 >= x.ceil3).length;
  console.log('Ворота R6:', ok >= 5 ? 'пройдено' : 'не пройдено', `(${ok}/10)`);
}
