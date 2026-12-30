import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { evaluate, initial, rng } from './lab.mjs';
const prefix = JSON.parse(readFileSync(new URL('./prefix.json', import.meta.url))).map((r) => Int8Array.from(r));
const VARIANTS = { A: { states: 2, steps: 2000, fresh: false }, B: { states: 2, steps: 1000, fresh: true }, C: { states: 8, steps: 500, fresh: false } };
const inits = (base, count, n) => Array.from({ length: count }, (_, i) => initial(base + i, n));

function run({ task, variant, seed }) {
  const { states, steps, fresh } = VARIANTS[variant], head = prefix.slice(0, task), r = rng(seed);
  const trit = () => ((r() * 3) | 0) - 1;
  const start = Int8Array.from({ length: 64 }, trit);
  const fixed = inits(seed * 1000, states);
  const score = (rule, set, opts) => evaluate([...head, rule], set, null, opts);
  let best = start, bestScore = fresh ? 0 : score(best, fixed), next = seed * 1000 + states;
  for (let step = 1; step < steps; step++) {
    const child = best.slice(), used = new Set();
    while (used.size < 3) {
      const row = (r() * 64) | 0;
      if (used.has(row)) continue;
      used.add(row);
      child[row] = ((child[row] + 1 + (r() < 0.5 ? 1 : 2)) % 3) - 1;
    }
    const set = fresh ? inits(next, states) : fixed;
    if (fresh) { next += states; bestScore = score(best, set); }
    const s = score(child, set);
    if (s >= bestScore) { best = child; bestScore = s; }
  }
  // відкладені стани: окремий діапазон насінь, спільний для всіх варіантів
  const test = inits(9_000_000, 16), big = inits(9_100_000, 4, 64);
  const round = (x) => +x.toFixed(4);
  return {
    task, variant, seed,
    train: round(score(best, fresh ? inits(next - states, states) : fixed)),
    base: round(score(start, test)), t32: round(score(best, test)), t128: round(score(best, test, { ticks: 128 })),
    big: round(score(best, big)), noisy: round(score(best, test, { noise: 0.005 })), rule: [...best],
  };
}

if (!isMainThread) parentPort.on('message', (job) => parentPort.postMessage(run(job)));
else {
  const jobs = [];
  for (const task of [0, 1, 2]) for (let seed = 3000; seed < 3020; seed++) for (const variant of Object.keys(VARIANTS)) jobs.push({ task, variant, seed });
  const out = [], total = jobs.length;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on('message', (m) => { out.push(m); if (out.length % 20 === 0) console.log(`${out.length}/${total}`); next(); });
    next();
  })));
  out.sort((a, b) => a.task - b.task || a.variant.localeCompare(b.variant) || a.seed - b.seed);
  writeFileSync(new URL('./r1_results.json', import.meta.url), JSON.stringify(out));
  const med = (x) => { const s = [...x].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  const passed = {};
  for (const task of [0, 1, 2]) for (const variant of Object.keys(VARIANTS)) {
    const X = out.filter((x) => x.task === task && x.variant === variant);
    const m = (k) => med(X.map((x) => x[k]));
    const gTrain = med(X.map((x) => x.train - x.base)), g32 = med(X.map((x) => x.t32 - x.base)), g128 = med(X.map((x) => x.t128 - x.base));
    const wins = X.filter((x) => x.t32 > x.base).length;
    const ok = g32 >= 0.8 * gTrain && g128 >= 0.8 * g32 && wins >= 18;
    if (ok) (passed[variant] ||= []).push(task);
    console.log(`T${task} ${variant}: база ${m('base').toFixed(3)} відбір ${m('train').toFixed(3)} нові ${m('t32').toFixed(3)} t128 ${m('t128').toFixed(3)} поле64 ${m('big').toFixed(3)} шум ${m('noisy').toFixed(3)} | g32/gTrain ${(g32 / gTrain).toFixed(2)} g128/g32 ${(g128 / g32).toFixed(2)} краще ${wins}/20 ${ok ? 'СТІЙКО' : ''}`);
  }
  console.log('Ворота R1:', Object.values(passed).some((t) => t.length >= 2) ? 'пройдено' : 'не пройдено', JSON.stringify(passed));
}
