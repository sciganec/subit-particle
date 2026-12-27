// Два раунди перебірного синтезу. node enum2.mjs <seedFrom> <seedTo> <out.json> [budget] [K]
import { mulberry32, rint } from './vm.mjs';
import { synth, family, apply, full, key, rich, sizeOf, subexprs, baseOps, BINARY, asOp } from './enum.mjs';

// Другий прихований рівень: g = p(h(·,·), h'(·,·)); задачі op(g(·,·),·) і тестові p(g(·,·), g'(·,·)).
export function family2(seed, { nMid = 24, nTest = 20 } = {}) {
  const { blocks: H, train } = family(seed);
  const rng = mulberry32(seed ^ 0x2E11), pick = (xs) => xs[rint(rng, xs.length)], seen = new Set(train.map(key));
  const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
  const leaf = () => (rng() < 0.5 ? A : B), use = (h, x, y) => Uint8Array.from(x, (v, i) => h[(v << 6) | y[i]]);
  const make = (n, gen) => { const out = []; for (let t = 0; out.length < n && t < 20000; t++) { const v = gen(), k = key(v); if (rich(v) && !seen.has(k)) { seen.add(k); out.push(v); } } return out; };
  const two = (xs) => apply(pick(BINARY), use(pick(xs), leaf(), leaf()), use(pick(xs), leaf(), leaf()));
  const G = make(3, () => two(H));
  const mid = make(nMid, () => apply(pick(BINARY), use(pick(G), leaf(), leaf()), leaf()));
  const test = make(nTest, () => two(G));
  return { H, G, train, mid, test };
}
// Пул підвиразів розміру 3 з розв'язків; повертає їх, відсортованими за частотою, з випадковим вирішенням нічиїх.
export function extract(solved, rng, skip = []) {
  const pool = new Map(), have = new Set(skip.map(key));
  for (const s of solved) {
    const mine = new Map();
    for (const e of subexprs(s.expr)) if (sizeOf(e) === 3) { const t = full(e), k = key(t); if (rich(t) && !have.has(k)) mine.set(k, t); }
    for (const [k, t] of mine) (pool.get(k) || pool.set(k, { t, n: 0, tie: rng() }).get(k)).n++;
  }
  const all = [...pool.values()];
  return { top: all.slice().sort((a, b) => b.n - a.n || a.tie - b.tie).map((c) => c.t), rand: all.slice().sort((a, b) => a.tie - b.tie).map((c) => c.t) };
}

export function runSeed(seed, budget, K) {
  const { H, G, train, mid, test } = family2(seed), rng = mulberry32(seed ^ 0xF00);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget).filter(Boolean);
  const s1 = solve([], train), e1 = extract(s1, rng), lib1 = e1.top.slice(0, K);
  const s2 = solve(lib1, mid), e2 = extract(s2, rng, lib1);
  const add = Math.min(K, e2.top.length, e1.top.length - lib1.length);
  const libs = { lib1, more1: lib1.concat(e1.top.slice(K, K + add)), rand2: lib1.concat(e2.rand.slice(0, add)),
    two: lib1.concat(e2.top.slice(0, add)), oracle: H.concat(G) };
  const got = (lib, set) => lib.filter((t) => set.some((h) => key(h) === key(t))).length;
  const row = { seed, nTest: test.length, solved1: s1.length, solved2: s2.length, add, hitH: got(lib1, H), hitG: got(libs.two, G) };
  for (const [name, lib] of Object.entries(libs)) row[name] = solve(lib, test).length / test.length;
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out, budget = 5e5, K = 3] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed, +budget, +K)); writeFileSync(out, JSON.stringify(rows)); }
}
