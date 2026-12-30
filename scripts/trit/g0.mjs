import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { search } from './lab.mjs';
const prefix = JSON.parse(readFileSync(new URL('./prefix.json', import.meta.url))).map((r) => Int8Array.from(r));
const TARGETS = [0.70, 0.80, 0.72];
const OPS = {
  U: null,
  V: (v) => Array.from(v, (x) => (x > 0 ? 1 : 0)),
  F: (v) => { const eps = 0.01 * v.reduce((s, x) => s + x, 0) / 64; return Array.from(v, (x) => x + eps); },
};
if (!isMainThread) {
  parentPort.on('message', ({ task, op, seed }) => {
    const r = search({ prefix: prefix.slice(0, task), seed, budget: 1500, target: TARGETS[task], weights: OPS[op] });
    parentPort.postMessage({ task, op, seed, evals: r.solved ? r.evals : 1500, solved: r.solved, score: +r.score.toFixed(4) });
  });
} else {
  const jobs = [];
  for (const task of [0, 1, 2]) for (let seed = 2000; seed < 2030; seed++) for (const op of Object.keys(OPS)) jobs.push({ task, op, seed });
  const out = [];
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((done) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on('message', (m) => { out.push(m); if (out.length % 30 === 0) console.log(out.length); next(); });
    next();
  })));
  out.sort((a, b) => a.task - b.task || a.seed - b.seed || a.op.localeCompare(b.op));
  writeFileSync(new URL('./g0_results.json', import.meta.url), JSON.stringify(out));
  const med = (x) => { const s = [...x].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  const sign = (w, n) => { let p = 0, c = 1; for (let k = 0; k <= n; k++) { if (k >= w) p += c; c = (c * (n - k)) / (k + 1); } return p / 2 ** n; };
  for (const task of [0, 1, 2]) {
    const get = (op) => out.filter((r) => r.task === task && r.op === op);
    const U = get('U');
    for (const op of ['U', 'V', 'F']) {
      const X = get(op), wins = X.filter((r, i) => r.evals < U[i].evals).length, losses = X.filter((r, i) => r.evals > U[i].evals).length;
      console.log(`T${task} ${op}: медіана ${med(X.map((r) => r.evals))}, розв'язано ${X.filter((r) => r.solved).length}/30` + (op === 'U' ? '' : `, проти U ${wins}:${losses}, p=${sign(wins, wins + losses).toExponential(2)}, U/X=${(med(U.map((r) => r.evals)) / med(X.map((r) => r.evals))).toFixed(2)}`));
    }
  }
}
