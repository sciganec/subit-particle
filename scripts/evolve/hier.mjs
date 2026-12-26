// Задачі з відомою ієрархією. node hier.mjs <seedFrom> <seedTo> <out.json> [gate]
import { writeFileSync } from 'node:fs';
import { mulberry32, rint, makeOps, run, INPUTS } from './vm.mjs';
import { compile, addOp, solve, randomProgs, nops } from './lib.mjs';

const tableKey = (t) => Buffer.from(t).toString('base64');
const onInputs = (t) => Uint8Array.from(INPUTS, ([a, b]) => t[(a << 6) | b]);
// корисна таблиця залежить від обох входів і має багато різних значень
function rich(t) {
  if (new Set(onInputs(t)).size < 16) return false;
  let da = false, db = false;
  for (let a = 0; a < 64 && !(da && db); a++) for (let b = 0; b < 64; b++) {
    if (t[(a << 6) | b] !== t[b]) da = true;
    if (t[(a << 6) | b] !== t[a << 6]) db = true;
  }
  return da && db;
}
// h(a,b) = p( q(x,y), r(z,w) ), де x..w — входи a, b у довільному порядку
function compose(rng, blocks) {
  const pick = () => blocks[rint(rng, blocks.length)], p = pick(), q = pick(), r = pick();
  const s = [rint(rng, 2), rint(rng, 2), rint(rng, 2), rint(rng, 2)];
  const t = new Uint8Array(4096);
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) {
    const v = [a, b];
    t[(a << 6) | b] = p[(q[(v[s[0]] << 6) | v[s[1]]] << 6) | r[(v[s[2]] << 6) | v[s[3]]]];
  }
  return t;
}
// Якщо з блоків не виходить досить різних функцій, родину генеруємо заново з тим самим потоком випадкових чисел.
export function family(seed, { n1 = 4, len1 = 3, n2 = 6, n3 = 6, maxTries = 100000 } = {}) {
  const base = makeOps('subit'), rng = mulberry32(seed ^ 0x41E2);
  for (let attempt = 1; ; attempt++) {
    const seen = new Set();
    const fresh = (make) => {
      for (let i = 0; i < maxTries; i++) { const t = make(), k = tableKey(t); if (rich(t) && !seen.has(k)) { seen.add(k); return t; } }
      throw new Error('degenerate');
    };
    const prog = () => Uint16Array.from({ length: len1 }, () => rint(rng, nops(base) * 64));
    try {
      const L1 = Array.from({ length: n1 }, () => fresh(() => compile(base, prog())));
      const L2 = Array.from({ length: n2 }, () => fresh(() => compose(rng, L1)));
      const L3 = Array.from({ length: n3 }, () => fresh(() => compose(rng, L2)));
      return { base, L1, L2, L3, attempt };
    } catch (e) { if (e.message !== 'degenerate') throw e; }
  }
}
export const withOps = (base, list) => list.reduce((T, t) => addOp(T, t), base);
export function assay(T, targets, seed, trials, budget) {
  let sum = 0, solved = 0, n = 0;
  targets.forEach((target, ti) => {
    for (let k = 0; k < trials; k++) {
      const r = solve(T, target, seed * 100000 + ti * 1000 + k, budget);
      sum += r.evals; solved += r.prog ? 1 : 0; n++;
    }
  });
  return { T: sum / n, solved: solved / n };
}
export const found = (T, targets, seed, budget) =>
  targets.map((t, i) => solve(T, t, seed * 104729 + i, budget).prog).filter(Boolean);
export { onInputs };

if (import.meta.url === `file://${process.argv[1]}`) {
  const [from, to, out, mode] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) {
    const { base, L1, L2, L3 } = family(seed);
    const held = L3.map(onInputs), row = { seed };
    const test = (T) => assay(T, held, seed, 10, 10000);
    row.none = test(base);
    row.oracle = test(withOps(base, [...L1, ...L2]));
    if (mode !== 'gate') {
      const p1 = found(base, L1.map(onInputs), seed, 40000);
      const lib1 = withOps(base, p1.map((p) => compile(base, p)));
      const t2 = L2.map(onInputs);
      const hier = found(lib1, t2, seed + 1, 40000), flat = found(base, t2, seed + 1, 40000);
      row.n1 = p1.length; row.nHier = hier.length; row.nFlat = flat.length;
      row.random = test(withOps(base, randomProgs(base, p1.map((p) => p.length), seed).map((p) => compile(base, p))));
      row.learned = test(lib1);
      row.hier = test(withOps(lib1, hier.map((p) => compile(lib1, p))));
      row.flat = test(withOps(lib1, flat.map((p) => compile(base, p))));
    }
    rows.push(row);
    writeFileSync(out, JSON.stringify(rows));
  }
}
