// Шум, схожий на корисне. node enum13.mjs <seedFrom> <seedTo> <out.json>
import { mulberry32, rint } from './vm.mjs';
import { synth, apply, key, rich, baseOps, BINARY, asOp } from './enum.mjs';
import { compress } from './enum3.mjs';
import { family3 } from './enum6.mjs';
import { usesLib } from './enum12.mjs';

export const NOISE = [0, 4, 16];
const A = Uint8Array.from({ length: 4096 }, (_, i) => i >> 6), B = Uint8Array.from({ length: 4096 }, (_, i) => i & 63);
// хибні сходинки: та сама будова, що й у корисних, але з інших композицій тих самих блоків
export function decoys(seed, H, G, F, used, n = 200) {
  const rng = mulberry32(seed ^ 0x601E), pick = (xs) => xs[rint(rng, xs.length)], seen = new Set(used.concat(H, G, F).map(key));
  const leaf = () => (rng() < 0.5 ? A : B), use = (h, x, y) => Uint8Array.from(x, (v, i) => h[(v << 6) | y[i]]);
  const make = (m, gen) => { const out = []; for (let t = 0; out.length < m && t < 20000; t++) { const v = gen(), k = key(v); if (rich(v) && !seen.has(k)) { seen.add(k); out.push(v); } } return out; };
  const two = (xs) => apply(pick(BINARY), use(pick(xs), leaf(), leaf()), use(pick(xs), leaf(), leaf()));
  const step = (xs) => () => apply(pick(BINARY), use(pick(xs), leaf(), leaf()), leaf());
  const G2 = make(3, () => two(H)), F2 = make(3, () => two(G));
  return { d2: G2.length ? make(n, step(G2)) : [], d3: F2.length ? make(n, step(F2)) : [] };
}

export function runSeed(seed, budget = 5e5, K = 3, k = 4) {
  const { H, G, F, train, mid: m1, mid2: m2, test: t0 } = family3(seed);
  const solve = (lib, targets) => synth(baseOps.concat(lib.map(asOp)), targets, budget);
  const found = (lib, targets) => solve(lib, targets).filter(Boolean);
  const { d2, d3 } = decoys(seed, H, G, F, train.concat(m1, m2, t0));
  const flat = solve([], m1.concat(m2, t0, d2, d3));
  const mid = m1.filter((_, i) => !flat[i]).slice(0, k);
  const mid2 = m2.filter((_, i) => !flat[m1.length + i]).slice(0, k);
  const test = t0.filter((_, i) => !flat[m1.length + m2.length + i]).slice(0, 20);
  const c9 = compress(found([], train), mulberry32(seed ^ 0xF02), 3 * K), c1 = c9.slice(0, K);
  const fill = (lib, n) => { const have = new Set(lib.map(key)); return lib.concat(c9.filter((t) => !have.has(key(t)))).slice(0, n); };
  const o2 = m1.length + m2.length + t0.length;
  const n2 = d2.filter((_, i) => !flat[o2 + i]).slice(0, 16), n3 = d3.filter((_, i) => !flat[o2 + d2.length + i]).slice(0, 16);
  const score = (lib) => found(lib, test).length / test.length;
  const row = { seed, nTest: test.length, nNoise2: n2.length, nNoise3: n3.length, oracle: score(H.concat(G, F)) };
  for (const m of NOISE) {
    const s2 = solve(c1, mid.concat(n2.slice(0, m)));
    for (const [tag, ok] of [['', Boolean], ['F', (x) => x && usesLib(x.expr)]]) {
      const c2x = compress(s2.filter(ok), mulberry32(seed ^ 0xF03), 2 * K, c1);
      const two = fill(c1.concat(c2x.slice(0, K)), 2 * K);
      const s3 = solve(two, mid2.concat(n3.slice(0, m)));
      const c3 = compress(s3.filter(ok), mulberry32(seed ^ 0xF05), K, two);
      const libs = { twoMore: fill(c1.concat(c2x), 3 * K), three: fill(two.concat(c3), 3 * K) };
      for (const [name, lib] of Object.entries(libs)) { row[name + tag + m] = score(lib); row[name + tag + 'Size' + m] = lib.length; }
      row['useful3' + tag + '_' + m] = s3.slice(0, mid2.length).filter(ok).length;
      row['useful2' + tag + '_' + m] = s2.slice(0, mid.length).filter(ok).length;
      row['noise2' + tag + '_' + m] = s2.slice(mid.length).filter(ok).length;
      row['noise3' + tag + '_' + m] = s3.slice(mid2.length).filter(ok).length;
    }
  }
  return row;
}

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const { writeFileSync } = process.getBuiltinModule('node:fs');
  const [from, to, out] = process.argv.slice(2), rows = [];
  for (let seed = +from; seed <= +to; seed++) { rows.push(runSeed(seed)); writeFileSync(out, JSON.stringify(rows)); }
}
