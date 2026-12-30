import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { rng } from './lab.mjs';
import { search, evaluate, layers, randomRule, WHO } from './ladder.mjs';

const TARGET = 0.72;
// ланцюг нижніх шарів із залежністю c = 1, як у R4
function chain(seed, maxDepth) {
  const below = [WHO], tasks = [];
  for (let depth = 2; depth <= maxDepth; depth++) {
    const s = seed + depth * 1000;
    const own = search({ below: below.slice(), seed: s, offset: 1, init: randomRule(s), budget: 600, target: TARGET });
    if (depth >= 3) tasks.push({ seed: s, depth, below: below.slice(), source: below[below.length - 1], own });
    below.push(own.best);
  }
  return tasks;
}
const identity = () => ({ pi: [0, 1, 2, 3], sigma: [0, 1, 2, 3], tau: [0, 1, 2, 3], omega: [-1, 0, 1] });
const apply = (op, rule) => Int8Array.from({ length: 64 }, (_, i) => op.omega[rule[op.pi[i >> 4] * 16 + op.sigma[(i >> 2) & 3] * 4 + op.tau[i & 3]] + 1]);
const linear = ({ alpha, beta, gamma }, delta) => ({ ...identity(), pi: [0, 1, 2, 3].map((d) => (alpha * d + beta * delta + gamma) % 4) });
const oracle = (delta) => linear({ alpha: 1, beta: 1, gamma: 0 }, delta);
function fitness(tasks, make, deltas) {
  let total = 0;
  for (const delta of deltas) for (const t of tasks) {
    const inits = [0, 1, 2, 3].map((k) => layers(t.seed * 10 + k, t.depth + 1));
    total += Math.min(TARGET, evaluate([...t.below, apply(make(delta), t.source)], inits, (1 + delta) % 4));
  }
  return total / (tasks.length * deltas.length);
}
function randomOp(seed) {
  const r = rng(seed), four = () => [0, 1, 2, 3].map(() => (r() * 4) | 0);
  return { pi: four(), sigma: four(), tau: four(), omega: [0, 1, 2].map(() => ((r() * 3) | 0) - 1) };
}
function train() {
  const tasks = [];
  for (let seed = 8100; seed < 8110; seed++) tasks.push(...chain(seed, 4));
  const r = rng(555);
  let P = identity(), score = fitness(tasks, () => P, [2]);
  const startScore = score;
  for (let step = 0; step < 400; step++) {
    const child = structuredClone(P), part = ['pi', 'sigma', 'tau', 'omega'][(r() * 4) | 0];
    child[part][(r() * child[part].length) | 0] = part === 'omega' ? ((r() * 3) | 0) - 1 : (r() * 4) | 0;
    const s = fitness(tasks, () => child, [2]);
    if (s >= score) { P = child; score = s; }
  }
  let L = null, best = -1;
  for (let alpha = 0; alpha < 4; alpha++) for (let beta = 0; beta < 4; beta++) for (let gamma = 0; gamma < 4; gamma++) {
    const p = { alpha, beta, gamma }, s = fitness(tasks, (d) => linear(p, d), [1, 2]);
    if (s > best) { best = s; L = p; }
  }
  return { P, PStart: startScore, PScore: score, L, LScore: best };
}
function test(seed, { P, L }) {
  const out = [];
  for (const t of chain(seed, 6)) {
    const base = { below: t.below, seed: t.seed, budget: 600, target: TARGET };
    const plan = {
      2: { F: randomRule(t.seed), T: t.source, O: apply(oracle(2), t.source), P: apply(P, t.source), Rn: apply(randomOp(t.seed + 3), t.source) },
      3: { F: randomRule(t.seed), O: apply(oracle(3), t.source), L: apply(linear(L, 3), t.source), P: apply(P, t.source) },
    };
    for (const [delta, arms] of Object.entries(plan)) for (const [arm, init] of Object.entries(arms)) {
      const x = search({ ...base, offset: (1 + Number(delta)) % 4, init });
      out.push({ seed, depth: t.depth, delta: Number(delta), arm, evals: x.solved ? x.evals : 600, solved: x.solved, score: +x.score.toFixed(4) });
    }
  }
  return out;
}

if (!isMainThread) {
  parentPort.on('message', (seed) => parentPort.postMessage(test(seed, workerData)));
} else {
  const ops = train();
  console.log('навчено', JSON.stringify(ops));
  const jobs = Array.from({ length: 20 }, (_, i) => 9000 + i), out = [];
  let done = 0;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((end) => {
    const w = new Worker(new URL(import.meta.url), { workerData: ops });
    const next = () => { const j = jobs.shift(); if (j !== undefined) w.postMessage(j); else { w.terminate(); end(); } };
    w.on('message', (x) => { out.push(...x); console.log(`насіння ${++done}/20`); writeFileSync(new URL('./r5_results.json', import.meta.url), JSON.stringify({ ops, runs: out })); next(); });
    next();
  })));
  const med = (x) => { const s = [...x].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  const sign = (w, n) => { let p = 0, c = 1; for (let k = 0; k <= n; k++) { if (k >= w) p += c; c = (c * (n - k)) / (k + 1); } return p / 2 ** n; };
  out.sort((a, b) => a.seed - b.seed || a.depth - b.depth);
  const get = (d, delta, arm) => out.filter((x) => x.depth === d && x.delta === delta && x.arm === arm);
  const cmp = (X, Y) => { const w = X.filter((x, i) => x.evals < Y[i].evals).length, l = X.filter((x, i) => x.evals > Y[i].evals).length; return { w, l, p: sign(w, w + l) }; };
  const m = (X) => med(X.map((x) => x.evals));
  let control = 0, gate = 0;
  for (const delta of [2, 3]) for (let d = 3; d <= 6; d++) {
    const arms = delta === 2 ? ['F', 'T', 'O', 'P', 'Rn'] : ['F', 'O', 'L', 'P'];
    const F = get(d, delta, 'F');
    console.log(`Δ=${delta} глибина ${d}: ` + arms.map((a) => { const X = get(d, delta, a), c = cmp(X, F); return `${a} ${m(X)} (розв. ${X.filter((x) => x.solved).length}${a === 'F' ? '' : `, ${c.w}:${c.l}`})`; }).join('; '));
    if (delta === 2) {
      const O = get(d, 2, 'O'), P = get(d, 2, 'P'), Rn = get(d, 2, 'Rn');
      if (m(O) * 2 <= m(F) && cmp(O, F).p < 0.05) control++;
      if (m(P) * 2 <= m(F) && cmp(P, F).p < 0.05 && cmp(P, Rn).p < 0.05) gate++;
    }
  }
  console.log(`Позитивний контроль: ${control >= 3 ? 'пройдено' : 'не пройдено'} (${control}/4)`);
  console.log(`Ворота R5: ${control >= 3 && gate >= 3 ? 'пройдено' : 'не пройдено'} (${gate}/4)`);
}
