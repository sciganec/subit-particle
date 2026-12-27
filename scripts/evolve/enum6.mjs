// Третій щабель ієрархії. node enum6.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32, rint } from './vm.mjs';
import { synth, apply, key, rich, baseOps, BINARY, asOp } from './enum.mjs';
import { family2 } from './enum2.mjs';
import { compress } from './enum3.mjs';

// f = p(g(·,·), g'(·,·)); задачі раунду 3: op(f(·,·),·); тестові: p(f, f').
export function family3(seed) {
  const { H, G, train, mid } = family2(seed, { nMid: 400, nTest: 0 });
  const rng = mulberry32(seed ^ 0x3E11), pick = (xs) => xs[rint(rng, xs.length)], seen = new Set(train.concat(mid).map(key));
  const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
  const leaf = () => (rng() < 0.5 ? A : B), use = (h, x, y) => Uint8Array.from(x, (v, i) => h[(v << 6) | y[i]]);
  const make = (n, gen) => { const out = []; for (let t = 0; out.length < n && t < 20000; t++) { const v = gen(), k = key(v); if (rich(v) && !seen.has(k)) { seen.add(k); out.push(v); } } return out; };
  const two = (xs) => apply(pick(BINARY), use(pick(xs), leaf(), leaf()), use(pick(xs), leaf(), leaf()));
  const F = make(3, () => two(G));
  const mid2 = make(120, () => apply(pick(BINARY), use(pick(F), leaf(), leaf()), leaf()));
  const test = make(60, () => two(F));
  return { H, G, F, train, mid, mid2, test };
}

export function runSeed(seed, budget = 5e5, K = 3) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const flat = solve([], m1.concat(m2, t0));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, 24);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, 24);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  // добір до потрібного розміру з решти блоків раунду 1
  const c9 = compress(found([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  const fill = (lib, n) => { const have = new Set(lib.map(key)); return lib.concat(c9.filter((t) => !have.has(key(t)))).slice(0, n); };
  const s2 = found(c1, mid);
  const c2x = compress(s2, mulberry32(seed ^ 0xF03), 2 * K, c1);
  const two = fill(c1.concat(c2x.slice(0, K)), 2 * K);
  const s3 = found(two, mid2);
  const c3 = compress(s3, mulberry32(seed ^ 0xF05), K, two);
  const libs = {
    none: [], two, twoMore: fill(c1.concat(c2x), 3 * K),
    three: fill(two.concat(c3), 3 * K), oracle: H.concat(G, F),
  };
  const row = { seed, nMid: mid.length, nMid2: mid2.length, nTest: test.length, solved2: s2.length, solved3: s3.length, add3: c3.length };
  for (const [name, lib] of Object.entries(libs)) { row[name] = found(lib, test).length / test.length; row[name + 'Size'] = lib.length; }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
