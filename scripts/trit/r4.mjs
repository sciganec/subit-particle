import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { search, WHO, randomRule, shuffled } from './ladder.mjs';

function run(seed) {
  const below = [WHO], out = [];
  for (let depth = 2; depth <= 6; depth++) {
    const s = seed + depth * 1000, base = { below: below.slice(), seed: s, budget: 600, target: 0.72 };
    const own = search({ ...base, offset: 1, init: randomRule(s) });
    if (depth >= 3) {
      const source = below[below.length - 1];
      const starts = { F: randomRule(s), T: source, S: shuffled(source, s + 7) };
      for (const offset of [1, 3]) for (const [arm, init] of Object.entries(starts)) {
        const x = arm === 'F' && offset === 1 ? own : search({ ...base, offset, init });
        out.push({ seed, depth, offset, arm, evals: x.solved ? x.evals : 600, solved: x.solved, score: +x.score.toFixed(4) });
      }
    } else out.push({ seed, depth, offset: 1, arm: 'F', evals: own.solved ? own.evals : 600, solved: own.solved, score: +own.score.toFixed(4) });
    below.push(own.best);
  }
  return out;
}

if (!isMainThread) parentPort.on('message', (seed) => parentPort.postMessage(run(seed)));
else {
  const jobs = Array.from({ length: 20 }, (_, i) => 8000 + i), out = [];
  let done = 0;
  await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((end) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => { const j = jobs.shift(); if (j !== undefined) w.postMessage(j); else { w.terminate(); end(); } };
    w.on('message', (x) => { out.push(...x); console.log(`насіння ${++done}/20`); next(); });
    next();
  })));
  out.sort((a, b) => a.seed - b.seed || a.depth - b.depth || a.offset - b.offset || a.arm.localeCompare(b.arm));
  writeFileSync(new URL('./r4_results.json', import.meta.url), JSON.stringify(out));
  const med = (x) => { const s = [...x].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  const sign = (w, n) => { let p = 0, c = 1; for (let k = 0; k <= n; k++) { if (k >= w) p += c; c = (c * (n - k)) / (k + 1); } return p / 2 ** n; };
  const get = (d, c, a) => out.filter((x) => x.depth === d && x.offset === c && x.arm === a);
  console.log(`глибина 2: F медіана ${med(get(2, 1, 'F').map((x) => x.evals))}`);
  let good = 0;
  for (const c of [1, 3]) for (let d = 3; d <= 6; d++) {
    const F = get(d, c, 'F'), T = get(d, c, 'T'), S = get(d, c, 'S');
    const cmp = (Y) => { const w = T.filter((x, i) => x.evals < Y[i].evals).length, l = T.filter((x, i) => x.evals > Y[i].evals).length; return { w, l, p: sign(w, w + l) }; };
    const f = cmp(F), s = cmp(S), m = (X) => med(X.map((x) => x.evals)), n = (X) => X.filter((x) => x.solved).length;
    if (c === 1 && m(T) * 2 <= m(F) && f.p < 0.05 && s.p < 0.05) good++;
    console.log(`c=${c} глибина ${d}: медіана F ${m(F)} T ${m(T)} S ${m(S)}; розв'язано ${n(F)}/${n(T)}/${n(S)}; T проти F ${f.w}:${f.l} p=${f.p.toExponential(2)}; T проти S ${s.w}:${s.l} p=${s.p.toExponential(2)}`);
  }
  console.log('Ворота R4:', good >= 3 ? 'пройдено' : 'не пройдено', `(${good}/4)`);
}
