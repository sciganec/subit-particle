// Відбір блоків за стисненням розв'язків. node enum3.mjs <seedFrom> <seedTo> <out.json> [budget]
import { mulberry32 } from './vm.mjs';
import { synth, full, key, rich, sizeOf, subexprs, baseOps, asOp } from './enum.mjs';
import { family2, extract } from './enum2.mjs';

// Жадібно: блок із найбільшою економією (кількість розв'язків × (розмір − 1)); використані вузли далі не рахуються.
export function compress(solved, rng, K, skip = []) {
  const have = new Set(skip.map(key)), cand = new Map();
  solved.forEach((s, i) => {
    for (const e of subexprs(s.expr)) {
      const size = sizeOf(e);
      if (e === s.expr || size < 2 || size > 5) continue;
      const t = full(e), k = key(t);
      if (!rich(t) || have.has(k)) continue;
      const c = cand.get(k) || cand.set(k, { t, size, occ: [], tie: rng() }).get(k);
      c.size = Math.min(c.size, size); c.occ.push({ i, e });
    }
  });
  const covered = solved.map(() => new Set()), out = [], left = new Set(cand.values());
  const free = (o) => subexprs(o.e).every((n) => !covered[o.i].has(n));
  while (out.length < K && left.size) {
    let best = null, bestU = -1, bestN = 0;
    for (const c of left) {
      const n = new Set(c.occ.filter(free).map((o) => o.i)).size;
      // блок, що трапляється лише в одному розв'язку, бере участь тільки коли інших немає
      const u = (n >= 2 ? 1000 : 0) + n * (c.size - 1) + c.tie / 2;
      if (u > bestU) { best = c; bestU = u; bestN = n; }
    }
    left.delete(best); out.push(best.t);
    if (bestN) for (const o of best.occ.filter(free)) for (const node of subexprs(o.e)) covered[o.i].add(node);
  }
  return out;
}

export function runSeed(seed, budget, K = 3) {
  const { H, G, train, mid, test } = family2(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget).filter(Boolean);
  const s1 = solve([], train);
  const f1 = extract(s1, mulberry32(seed ^ 0xF00)).top.slice(0, K);
  const f2 = extract(solve(f1, mid), mulberry32(seed ^ 0xF01), f1).top.slice(0, K);
  const c6 = compress(s1, mulberry32(seed ^ 0xF02), 2 * K), c1 = c6.slice(0, K);
  const c2 = compress(solve(c1, mid), mulberry32(seed ^ 0xF03), K, c1);
  const libs = { compMore1: c6, freqTwo: f1.concat(f2), compTwo: c1.concat(c2), oracle: H.concat(G) };
  const got = (lib, set) => lib.filter((t) => set.some((h) => key(h) === key(t))).length;
  const row = { seed, hitH: got(c1, H), hitG: got(c2, G), sizes: Object.fromEntries(Object.entries(libs).map(([n, l]) => [n, l.length])) };
  for (const [name, lib] of Object.entries(libs)) row[name] = solve(lib, test).length / test.length;
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out, budget = 5e5] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed, +budget)); writeFileSync(out, JSON.stringify(rows)); }
}
