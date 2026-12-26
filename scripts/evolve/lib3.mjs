// Роадмап 2, крок 2б. node lib3.mjs <seedFrom> <seedTo> <out.json>
import { writeFileSync } from 'node:fs';
import { makeOps, run, mulberry32, rint, NOPS } from './vm.mjs';
import { TRAIN } from './tasks.mjs';
import { probes } from './colonies.mjs';
import { learned, compile, addOp, solve, assayLib } from './lib.mjs';

const withOps = (base, list) => list.reduce((T, t) => addOp(T, t), base);
const [from, to, out] = process.argv.slice(2), rows = [], base = makeOps('subit');
for (let seed = +from; seed <= +to; seed++) {
  const first = learned(base, TRAIN, seed).map((p) => compile(base, p)), lib1 = withOps(base, first);
  const targets = probes(seed, 40);
  const second = targets.slice(0, 20).map((t, i) => solve(lib1, t, seed * 104729 + i, 20000).prog)
    .filter(Boolean).map((p) => compile(lib1, p));
  const pool = first.concat(second), full = withOps(base, pool), use = pool.map(() => 0);
  targets.slice(20).forEach((t, i) => {
    const p = solve(full, t, seed * 130363 + i, 20000).prog;
    if (!p) return;
    const ref = run(full, p, new Uint8Array(64)).join();
    p.forEach((c, j) => {
      const op = (c >> 6) - NOPS;
      if (op >= 0 && run(full, p.filter((_, x) => x !== j), new Uint8Array(64)).join() !== ref) use[op]++;
    });
  });
  const K = first.length, rng = mulberry32(seed ^ 0xC0DE);
  const top = pool.map((t, i) => ({ t, i, u: use[i], tie: rng() })).sort((a, b) => b.u - a.u || a.tie - b.tie).slice(0, K);
  const rest = pool.slice(), rand = [];
  while (rand.length < K && rest.length) rand.push(rest.splice(rint(rng, rest.length), 1)[0]);
  const conds = { learned: lib1, hier: full, pruned: withOps(base, top.map((x) => x.t)), randprune: withOps(base, rand) };
  const row = { seed, K, pool: pool.length, fromSecond: top.filter((x) => x.i >= K).length, use };
  for (const [name, T] of Object.entries(conds)) row[name] = assayLib(T, seed);
  rows.push(row);
  writeFileSync(out, JSON.stringify(rows));
}
